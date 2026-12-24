import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, expect, it, vi } from 'vitest'
import { createScan, getEvents } from '../db.js'
import { carryOver } from '../rescan.js'
import type { Finding } from '../types.js'
import { reviewWithAgents } from './review.js'

// Agents are replaced by fixed answers, this checks how the iterations are run.
const answers: Record<string, any[]> = {}
const started: { label: string; prompt: string }[] = []
vi.mock('./loop.js', () => ({
  runAgent: async ({ label, agent, prompt }: any) => {
    started.push({ label, prompt })
    const answer = answers[label.match(/^lead (report|merge|compact)/)?.[0] ?? agent].shift()
    if (answer instanceof Error) throw answer
    return answer
  },
}))

const nothing = { summary: 'Nothing.', reviews: [], new_findings: [] }
const report = { summary: 'Done.', top_risks: [], next_steps: [] }
const issue = { title: 'No login check', severity: 'high', file: 'a.js', line: 1, line_text: 'run(x)', reason: 'open', fix: 'check login' }
let dir: string

beforeEach(async () => {
  started.length = 0
  answers.brainstormer = [{ ideas: [] }]
  dir = await mkdtemp(join(tmpdir(), 'review-'))
  await writeFile(join(dir, 'a.js'), 'run(x)\n')
})

async function review(findings: Finding[], rounds: number) {
  const settings = { rounds }
  const scanId = createScan('https://github.com/me/' + Math.random(), settings)
  await reviewWithAgents({ scanId, repoUrl: 'x', dir, files: ['a.js'], findings, settings, stopped: () => false })
  return getEvents(scanId).filter((e) => e.agent === 'pipeline').map((e) => e.type)
}

it('calls the brainstormer when the lead has no ideas, until it has none either', async () => {
  const findings: Finding[] = []
  answers.lead = [{ reason: 'start', exhausted: false, tasks: [{ agent: 'auth', task: 'Check routes', finding_ids: [] }] }, { reason: 'nothing left', exhausted: true, tasks: [] }]
  answers.auth = [{ ...nothing, new_findings: [issue, { ...issue, line_text: 'made up' }] }, nothing]
  answers.validator = [{ reviews: [] }]
  answers.brainstormer = [{ ideas: [{ agent: 'auth', idea: 'Look at the order of steps' }] }, { ideas: [] }]
  answers['lead report'] = [report]

  const events = await review(findings, 5)
  expect(started.map((s) => s.label)).toEqual(['lead', 'auth', 'validator', 'lead #2', 'brainstormer', 'auth #2', 'brainstormer #2', 'lead report'])
  expect(events).toEqual(['round', 'round_done', 'exhausted', 'round', 'round_done', 'exhausted', 'status'])
  expect(findings).toHaveLength(1) // the made up line is dropped
  expect(findings[0].verdict).toBe('unsure') // the validator did not answer for it
  expect(started[4].prompt).toContain('Check routes') // the brainstormer sees what was tried
})

it('gives the brainstormer one iteration when the lead used all of its own', async () => {
  const idea = { ideas: [{ agent: 'auth', idea: 'Look at the order of steps' }] }
  answers.lead = [{ reason: 'start', exhausted: false, tasks: [{ agent: 'auth', task: 'Check routes', finding_ids: [] }] }]
  answers.auth = [nothing, nothing]
  answers.brainstormer = [idea, idea]
  answers['lead report'] = [report]

  await review([], 1)
  expect(started.map((s) => s.label)).toEqual(['lead', 'auth', 'brainstormer', 'auth #2', 'lead report'])
})

it('an agent changes only its own findings, and open findings always give top risks', async () => {
  const ci = { id: 'c1', category: 'ci', rule: 'r', title: 'T', severity: 'high', file: 'a.js', fix: 'f', verdict: 'confirmed', reviewedBy: 'supply_chain' } as Finding
  answers.lead = [{ reason: 'x', exhausted: false, tasks: [{ agent: 'auth', task: 'Look', finding_ids: [] }] }]
  answers.auth = [{ ...nothing, reviews: [{ finding_ids: ['c1'], verdict: 'false_positive', severity: 'low', reason: 'no' }] }]
  answers['lead report'] = [report]
  const settings = { rounds: 1 }
  const result = await reviewWithAgents({ scanId: createScan('https://github.com/me/x', settings), repoUrl: 'x', dir, files: ['a.js'], findings: [ci], settings, stopped: () => false })
  expect(ci).toMatchObject({ verdict: 'confirmed', severity: 'high' })
  expect(result.topRisks.map((r) => r.findingId)).toEqual(['c1'])
})

it('writes no report when every specialist failed', async () => {
  answers.lead = [{ reason: 'x', exhausted: false, tasks: [{ agent: 'auth', task: 'Look', finding_ids: [] }] }]
  answers.auth = [new Error('No credit')]
  await expect(review([], 1)).rejects.toThrow('No credit')
})

it('never changes the verdict of the user', async () => {
  const mine = { id: 'aaaaaaaaaaaa', category: 'ci', rule: 'r', title: 'T', severity: 'low', file: 'a.js', fix: 'f', verdict: 'false_positive', reviewedBy: 'user', note: 'test code' } as Finding
  answers.lead = [{ reason: 'x', exhausted: false, tasks: [{ agent: 'supply_chain', task: 'Look', finding_ids: [] }] }]
  answers.supply_chain = [{ ...nothing, reviews: [{ finding_ids: ['aaaaaaaaaaaa'], verdict: 'confirmed', severity: 'high', reason: 'no' }] }]
  answers['lead report'] = [report]
  const list = [{ ...mine, line: 1 }]
  answers.supply_chain[0].new_findings = [issue] // the same line again, as a new finding
  await review(list, 1)
  expect(list).toHaveLength(1)
  Object.assign(mine, list[0])
  expect(mine).toMatchObject({ verdict: 'false_positive', severity: 'low' })
  expect(started[0].prompt).toContain('marked by the user: test code')
})

it('a rescan keeps verdicts, finds agent issues at their new line, and reports what is fixed', async () => {
  await writeFile(join(dir, 'a.js'), '// new line\nrun(x)\n')
  const base = { category: 'code', rule: 'r', title: 'T', severity: 'high', file: 'a.js', fix: 'f' } as const
  const scanner: Finding = { ...base, id: 's1', line: 1 }
  const previous: Finding[] = [
    { ...scanner, verdict: 'false_positive', reviewedBy: 'user' },
    { ...base, id: 'agent1', line: 1, snippet: 'run(x)', foundBy: 'auth', verdict: 'confirmed' },
    { ...base, id: 'gone', line: 9, snippet: 'old()', foundBy: 'auth', verdict: 'confirmed' },
  ]
  const { findings, fixed } = await carryOver(previous, [scanner, { ...base, id: 's2' }], dir, ['a.js'])
  expect(findings.map((f) => [f.id, f.known, f.verdict, f.line])).toEqual([
    ['s1', true, 'false_positive', 1], ['s2', false, undefined, undefined], ['agent1', true, 'confirmed', 2],
  ])
  expect(fixed.map((f) => f.id)).toEqual(['gone'])
})

it('merges duplicates into one finding, but never a package', async () => {
  const f = (id: string, more: Partial<Finding> = {}): Finding => ({ id, category: 'ci', rule: 'r', title: id, severity: 'low', file: 'a.js', fix: 'f', verdict: 'confirmed', ...more })
  const list = [f('a'), f('b', { severity: 'high' }), f('c'), f('p', { package: { name: 'p', version: '1.0.0', dev: false, direct: true } })]
  answers.lead = [{ reason: 'x', exhausted: false, tasks: [{ agent: 'supply_chain', task: 'Look', finding_ids: [] }] }]
  answers.supply_chain = [nothing]
  answers['lead merge'] = [{ groups: [{ keep_id: 'a', duplicate_ids: ['a', 'b', 'p', 'unknown'], reason: 'same' }, { keep_id: 'b', duplicate_ids: ['c'], reason: 'b is already merged' }] }]
  answers['lead report'] = [report]
  await review(list, 1)
  expect(list.map((x) => x.duplicateOf)).toEqual([undefined, 'a', undefined, undefined])
  expect(list[0].severity).toBe('high')
})

it('keeps every finding and a short history in a scan with 50 iterations', async () => {
  const findings: Finding[] = []
  await writeFile(join(dir, 'a.js'), Array.from({ length: 50 }, (_, i) => `run(${i})`).join('\n'))
  const rounds = Array.from({ length: 50 }, (_, i) => i)
  answers.lead = rounds.map((i) => ({ reason: 'x', exhausted: false, tasks: [{ agent: 'auth', task: `Task number ${i}. ` + 'Look at the routes. '.repeat(30), finding_ids: [] }] }))
  answers.auth = rounds.map((i) => ({ ...nothing, summary: 'Long story. '.repeat(60), new_findings: [{ ...issue, title: `Issue ${i}`, line: i + 1, line_text: `run(${i})` }] }))
  answers.validator = rounds.map(() => ({ reviews: [] }))
  answers['lead merge'] = [{ groups: [] }]
  answers['lead report'] = [report]
  answers['lead compact'] = rounds.map(() => ({ checked: ['routes: nothing new'], leads: ['app.js:9 not finished'] }))

  await review(findings, 50)
  const last = started.filter((s) => /^lead( #\d+)?$/.test(s.label)).at(-1)!.prompt
  for (const i of rounds.slice(0, 49)) expect(last).toContain(`| Issue ${i} |`)
  expect(last).toContain('Task number 48.')
  expect(last).not.toContain('Task number 5.')
  expect(last).toContain('app.js:9 not finished')
  expect(last.length / 4).toBeLessThan(12_000)
})
