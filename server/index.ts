import fastifyStatic from '@fastify/static'
import Fastify from 'fastify'
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { z } from 'zod'
import { createScan, getEvents, getRunLog, getScan, listRuns, listScans, type ScanEvent } from './db.js'
import { bus } from './events.js'
import { GITHUB_URL } from './github.js'
import { meta } from './meta.js'
import { runScan } from './scan.js'

const app = Fastify({ logger: true })

const NewScan = z.object({
  repoUrl: z.string().trim().regex(GITHUB_URL, 'Use a public GitHub repo URL, like https://github.com/owner/repo'),
})

app.post('/api/scans', async (req, reply) => {
  const body = NewScan.safeParse(req.body)
  if (!body.success) return reply.code(400).send({ error: body.error.issues[0].message })
  const id = createScan(body.data.repoUrl)
  runScan(id, body.data.repoUrl) // runs in the background, progress goes to /events
  return reply.code(201).send({ id })
})

app.get('/api/scans', async () => listScans())

// Agents, tools, rules and limits, read from the code. The UI builds the graph and "How it works" from it.
app.get('/api/meta', async () => meta())

app.get<{ Params: { id: string } }>('/api/scans/:id', async (req, reply) => {
  return getScan(req.params.id) ?? reply.code(404).send({ error: 'Scan not found' })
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
  reply.hijack()
  reply.raw.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' })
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

await app.listen({ port: Number(process.env.PORT ?? 3000), host: '0.0.0.0' })
