import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { createScan, failInterrupted, getEvents, getRunLog, getScan, isScanning, listRuns, listScans, previousScan, updateScan, type Scan, type ScanEvent } from './db.js'
import { useKey } from './agents/claude.js'
import { bus } from './events.js'
import { loadDemo } from './demo.js'
import { createFix, openPullRequest, revalidate } from './fix.js'
import { GITHUB_URL } from './github.js'
import { meta } from './meta.js'
import { rank } from './report.js'
import { runScan, statsOf, stopScan } from './scan.js'
import type { Finding } from './types.js'

loadDemo()
failInterrupted()

const app = Fastify({ logger: true })

// Only JSON requests can change something. Browsers do not let other websites send those here.
app.addHook('onRequest', async (req, reply) => {
  if (req.method === 'POST' && !req.headers['content-type']?.startsWith('application/json')) return reply.code(415).send({ error: 'Send JSON' })
})

const USE_GITHUB = 'Use a public GitHub repo URL, like https://github.com/owner/repo'
const NewScan = z.object({
  repoUrl: z.string(USE_GITHUB).trim().regex(GITHUB_URL, USE_GITHUB)
    .transform((url) => url.replace(/(\.git)?\/?$/, '')),
  rounds: z.int().min(1).max(50).default(3),
})

app.post('/api/scans', async (req, reply) => {
  const body = NewScan.safeParse(req.body)
  if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message })
  const { repoUrl, ...settings } = body.data
  if (isScanning(repoUrl)) return reply.code(409).send({ error: 'A scan of this repository is already running' })
  const id = createScan(repoUrl, settings)
  runScan(id, repoUrl, settings) // runs in the background, progress goes to /events
  return reply.code(201).send({ id })
})

app.get('/api/scans', async () => listScans())

// Agents, tools, rules and limits, read from the code. The UI builds the graph and "How it works" from it.
app.get('/api/meta', async () => meta())

app.post('/api/key', async (req, reply) => {
  const body = z.object({ key: z.string().trim().min(1) }).safeParse(req.body)
  if (!body.success) return reply.code(400).send({ error: 'Enter a key' })
  try {
    await useKey(body.data.key)
    return { ok: true }
  } catch (err) {
    return reply.code(400).send({ error: (err as Error).message })
  }
})

app.get<{ Params: { id: string } }>('/api/scans/:id', async (req, reply) => {
  return getScan(req.params.id) ?? reply.code(404).send({ error: 'Scan not found' })
})

app.post<{ Params: { id: string } }>('/api/scans/:id/stop', async (req) => {
  stopScan(req.params.id)
  return { ok: true }
})

// The user's own verdict. It stays in later scans, and agents do not change it.
const Mark = z.strictObject({ verdict: z.enum(['confirmed', 'false_positive']), reason: z.string().max(500).default('') })

async function mark(scan: Scan, finding: Finding, body: unknown) {
  const { verdict, reason } = Mark.parse(body)
  // the next scan takes the marks from the newest one
  if (isScanning(scan.repoUrl) || previousScan(scan.repoUrl)?.id !== scan.id) throw new Error('Mark it in the newest scan of this repository, when it is done')
  const findings = scan.findings.map((f) => (f.id === finding.id || f.duplicateOf === finding.id ? { ...f, verdict, note: reason, reviewedBy: 'user' } : f))
  const report = { ...scan.report!, risk: rank(findings)[0]?.severity ?? ('none' as const), outdated: true }
  updateScan(scan.id, { findings, report, stats: statsOf(findings, scan.fixed) })
}

// Actions on one finding. The answer comes when the work is done, the agent's steps go to /events meanwhile.
const actions = { revalidate, fix: createFix, pr: openPullRequest, mark }
const busy = new Set<string>()

app.post<{ Params: { id: string; findingId: string; action: string } }>('/api/scans/:id/findings/:findingId/:action', async (req, reply) => {
  const scan = getScan(req.params.id)
  const finding = scan?.findings.find((f) => f.id === req.params.findingId)
  const action = Object.hasOwn(actions, req.params.action) && actions[req.params.action as keyof typeof actions]
  if (!scan || !finding || !action) return reply.code(404).send({ error: 'Not found' })
  if (scan.status !== 'done') return reply.code(409).send({ error: 'Wait until the scan is done' })
  const key = scan.id + finding.id
  if (busy.has(key)) return reply.code(409).send({ error: 'Something else is running for this finding' })
  busy.add(key)
  try {
    await action(scan, finding, req.body)
    return { ok: true }
  } catch (err) {
    if (err instanceof z.ZodError) return reply.code(400).send({ error: err.issues[0].message })
    return reply.code(502).send({ error: (err as Error).message })
  } finally {
    busy.delete(key)
  }
})

app.get<{ Params: { id: string } }>('/api/scans/:id/runs', async (req) => listRuns(req.params.id))

// Full log of one agent run, as a JSON download.
app.get<{ Params: { runId: string } }>('/api/runs/:runId/log', async (req, reply) => {
  const log = getRunLog(Number(req.params.runId))
  if (!log) return reply.code(404).send({ error: 'Run not found' })
  return reply.header('content-disposition', `attachment; filename="${log.label.replace(/\W+/g, '-')}-run-${log.id}.json"`).send(log)
})

// Server-sent events: first the saved history, then new events live.
// After a reconnect the browser sends Last-Event-ID, and we continue from there.
app.get<{ Params: { id: string } }>('/api/scans/:id/events', (req, reply) => {
  const { id } = req.params
  if (!getScan(id)) return reply.code(404).send({ error: 'Scan not found' })
  reply.hijack()
  reply.raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
  reply.raw.flushHeaders()
  const send = (e: ScanEvent) => reply.raw.write(`id: ${e.id}\ndata: ${JSON.stringify(e)}\n\n`)

  getEvents(id, Number(req.headers['last-event-id'] ?? 0)).forEach(send)
  bus.on(id, send)
  req.raw.on('close', () => bus.off(id, send))
})

// In production the built frontend is served from here.
const web = resolve('dist/web')
if (existsSync(web)) {
  await app.register(fastifyStatic, { root: web })
  app.setNotFoundHandler((req, reply) => {
    if (req.url.startsWith('/api/')) return reply.code(404).send({ error: 'Not found' })
    return reply.sendFile('index.html')
  })
}

// There is no login, so only this computer can connect. Docker sets HOST and publishes the port on 127.0.0.1.
await app.listen({ port: Number(process.env.PORT ?? 3000), host: process.env.HOST ?? '127.0.0.1' })
