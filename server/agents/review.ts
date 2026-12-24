import { z } from 'zod'
import { updateScan } from '../db.js'
import { emit } from '../events.js'
import { fillTopRisks, rank } from '../report.js'
import { fingerprint } from '../scanners/files.js'
import { maskSecrets } from '../scanners/secrets.js'
import { SEVERITIES, type Finding, type Report, type ScanSettings } from '../types.js'
import { AGENT_MODEL, LEAD_MODEL } from './claude.js'
import { compact, describe, history, known, line, newMemory } from './context.js'
import { runAgent, type Tool } from './loop.js'
import {
  BRAINSTORMER, BRAINSTORMER_PROMPT, COMPACT_PROMPT, LEAD, LEAD_PROMPT, MERGE_PROMPT, PLANNER, PLANNER_PROMPT, REPORT_PROMPT, SPECIALISTS, VALIDATOR, VALIDATOR_PROMPT, specialistPrompt,
} from './roster.js'
import { repoTools } from './tools.js'

export const MAX_TASKS = 5 // in one iteration
export const BRAINSTORM_ROUNDS = 5 // extra iterations when the lead has no ideas left

const severity = z.enum(SEVERITIES)
const verdict = z.enum(['confirmed', 'false_positive', 'unsure'])
const specialist = z.enum(SPECIALISTS.map((a) => a.id))

const planIteration = z.strictObject({
  reason: z.string().describe('Why these tasks, or why there is nothing left to try. 1-2 sentences'),
  exhausted: z.boolean().describe('true when you have no new idea that is likely to find a real problem'),
  tasks: z.array(z.strictObject({
    agent: specialist,
    task: z.string().describe('What to look at and what to look for, with files. 1-3 sentences'),
    finding_ids: z.array(z.string()).describe('Known findings to check again, usually []'),
  })).describe(`At most ${MAX_TASKS}`),
})

const submitIdeas = z.strictObject({
  ideas: z.array(z.strictObject({
    agent: specialist.describe('Who should check it'),
    idea: z.string().describe('What could be wrong, in which file, and how to check it. 1-3 sentences'),
  })),
})

const submitResults = z.strictObject({
  summary: z.string().describe('2-4 sentences for the lead: what you checked and what matters most'),
  reviews: z.array(z.strictObject({ finding_ids: z.array(z.string()), verdict, severity, reason: z.string() })),
  new_findings: z.array(z.strictObject({
    title: z.string(),
    severity,
    file: z.string(),
    line: z.number(),
    line_text: z.string().describe('The text of that line, copied exactly from read_file'),
    reason: z.string(),
    fix: z.string(),
  })),
})

// The API makes the model pick one of these ids, so an answer never points to a finding that does not exist.
const idOf = (list: Finding[]) => (list.length ? z.enum(list.map((f) => f.id)) : z.string())

const submitValidation = (issues: Finding[]) => z.strictObject({
  reviews: z.array(z.strictObject({ finding_id: idOf(issues), verdict, severity, reason: z.string() })),
})

const saveNotes = z.strictObject({ checked: z.array(z.string()), leads: z.array(z.string()) })

const mergeDuplicates = z.strictObject({
  groups: z.array(z.strictObject({
    keep_id: z.string().describe('The finding that stays in the list'),
    duplicate_ids: z.array(z.string()),
    reason: z.string().describe('Why it is the same problem, one short sentence'),
  })),
})

const submitPlan = (testable: Finding[]) => z.strictObject({
  steps: z.array(z.strictObject({
    finding_id: idOf(testable),
    endpoint: z.string().describe('METHOD /path'),
    parameter: z.string().describe('The request field that carries user input, e.g. "body.password"'),
    auth: z.enum(['none', 'logged-in user', 'admin']),
    check: z.string().describe('Safe behaviour the endpoint must show after the fix'),
  })),
})

const submitReport = (confirmed: Finding[]) => z.strictObject({
  summary: z.string().describe('At most 2 short sentences: the overall state and the worst problem. No counts, they are shown next to it'),
  top_risks: z
    .array(z.strictObject({ finding_id: idOf(confirmed), why: z.string().describe('One sentence: what an attacker can do and where'), fix: z.string().describe('One sentence') }))
    .describe('The 3 things to fix first, confirmed findings only'),
  next_steps: z.array(z.string()).describe('Ordered action plan, 3-5 items, one short sentence each. Do not repeat the fixes of the top risks'),
})

type Task = z.infer<typeof planIteration>['tasks'][number]
type Input = { scanId: string; repoUrl: string; dir: string; files: string[]; findings: Finding[]; settings: ScanSettings; stopped: () => boolean }

// The review: iterations of "plan, run specialists in parallel, validate", then the plan for testers and the report.
// New findings are added to the "findings" array that was passed in.
export async function reviewWithAgents({ scanId, repoUrl, dir, files, findings, settings, stopped }: Input): Promise<Report> {
  const tools = repoTools(dir, files)
  const memory = newMemory(findings)
  const byId = new Map(findings.map((f) => [f.id, f]))
  const runs: Record<string, number> = {}

  // Starts an agent with a fresh conversation. "submit" is the shape of its answer.
  async function run<T extends z.ZodObject>(agent: { id: string; tools: string[] }, system: string, prompt: string, submit: [name: string, schema: T], label?: string, check?: (result: z.infer<T>) => void) {
    runs[agent.id] = (runs[agent.id] ?? 0) + 1
    const result = await runAgent({
      scanId,
      label: label ?? (runs[agent.id] > 1 ? `${agent.id} #${runs[agent.id]}` : agent.id),
      agent: agent.id,
      model: agent.id === LEAD.id ? LEAD_MODEL : AGENT_MODEL,
      system,
      prompt,
      tools: agent.tools.map((n) => {
        const tool = tools[n as keyof typeof tools] as Tool
        if (n !== 'read_file') return tool
        return { ...tool, run: (input: any) => {
          (memory.filesRead[agent.id] ??= new Set()).add(input.path)
          return tool.run(input)
        } }
      }),
      finish: { name: submit[0], description: 'Submit the result. This ends your work.', schema: submit[1], run: (result: any) => { check?.(result); return 'Saved.' } },
    })
    return result as z.infer<T>
  }

  // the model sometimes writes finding ids, show the place in the code instead
  const readable = (text: string) =>
    text.replace(/\b[0-9a-f]{12}\b/g, (id) => {
      const f = byId.get(id)
      return f ? f.package ? f.package.name : f.file + (f.line ? ':' + f.line : '') : id
    })

  // A new issue from an agent is kept only if its line really exists in the repo.
  async function checkEvidence(file: string, lineNo: number, text: string) {
    if (!files.includes(file)) return null
    const lines = (await tools.read(file)).split('\n')
    const want = text.replace(/^\d+:\s/, '').trim()
    for (const n of [lineNo, lineNo - 1, lineNo + 1, lineNo - 2, lineNo + 2]) {
      const got = lines[n - 1]?.trim()
      if (got && (got === want || maskSecrets(got) === want)) return n
    }
    return null
  }

  async function runSpecialist({ agent: agentId, task, finding_ids }: Task) {
    const agent = SPECIALISTS.find((a) => a.id === agentId)!
    const first = !runs[agentId]
    const label = first ? agentId : `${agentId} #${runs[agentId] + 1}`
    // the first run reviews everything in its area that has no verdict yet
    const assigned = first ? findings.filter((f) => agent.reviews(f) && !f.verdict) : finding_ids.map((id) => byId.get(id)).filter((f) => f !== undefined)
    let asked = false
    const result = await run(
      agent,
      specialistPrompt(agent),
      [
        `Task from the lead: ${task}`,
        `Repository: ${repoUrl} (${files.length} files)`,
        `Findings to review (${assigned.length}):\n${assigned.map(describe).join('\n') || 'none'}`,
        known(memory, (f) => !f.package && !assigned.includes(f)),
      ].join('\n\n'),
      ['submit_results', submitResults],
      label,
      // small models sometimes lose a part of a long answer, so ask once for what is missing
      ({ summary, reviews }) => {
        if (asked) return
        if (/<\/?(summary|parameter)/.test(summary)) {
          asked = true
          throw new Error('Not saved: other fields ended up inside the summary. Call submit_results again with every field in its place.')
        }
        const reviewed = new Set(reviews.flatMap((r) => r.finding_ids))
        const missing = assigned.filter((f) => !reviewed.has(f.id))
        if (!missing.length) return
        asked = true
        throw new Error(`Not saved: ${missing.length} findings have no review: ${missing.map((f) => f.id).join(', ')}. Call submit_results again with the full result.`)
      },
    )

    const verdicts = { confirmed: 0, false_positive: 0, unsure: 0 }
    for (const review of result.reviews) {
      for (const f of review.finding_ids.map((id) => byId.get(id))) {
        if (!f || !assigned.includes(f) || f.reviewedBy === 'user') continue
        Object.assign(f, { verdict: review.verdict, severity: review.severity, reason: review.reason, reviewedBy: agentId })
        verdicts[review.verdict]++
      }
    }

    const added: Finding[] = []
    for (const issue of result.new_findings) {
      const lineNo = await checkEvidence(issue.file, issue.line, issue.line_text)
      const marked = findings.some((f) => f.reviewedBy === 'user' && f.verdict === 'false_positive' && f.file === issue.file && f.line === lineNo)
      const duplicate = findings.some((f) => f.foundBy && f.file === issue.file && f.line === lineNo && !added.includes(f))
      if (!lineNo || duplicate || marked) {
        const why = marked ? 'The user marked this line as a false positive' : duplicate ? 'This line is already reported' : 'This line does not exist in the repository'
        emit(scanId, label, 'rejected', { title: issue.title, file: issue.file, line: issue.line, why })
        continue
      }
      const snippet = maskSecrets(issue.line_text.replace(/^\d+:\s/, '').trim()).slice(0, 200)
      const f: Finding = {
        id: fingerprint('agent', issue.file, snippet, issue.title),
        category: agent.category,
        rule: 'agent-' + agentId,
        title: issue.title,
        severity: issue.severity,
        file: issue.file,
        line: lineNo,
        snippet,
        fix: issue.fix,
        verdict: 'unsure', // until the Validator has looked at it
        reason: issue.reason,
        reviewedBy: agentId,
        foundBy: agentId,
        known: false,
      }
      if (byId.has(f.id)) continue
      findings.push(f)
      byId.set(f.id, f)
      added.push(f)
      emit(scanId, label, 'new_finding', { id: f.id, title: f.title, severity: f.severity, file: f.file, line: lineNo })
    }
    emit(scanId, label, 'verdicts', { ...verdicts, newFindings: added.length, rejected: result.new_findings.length - added.length })
    return { added, summary: result.summary }
  }

  // Marks each issue as confirmed, false positive or unsure. Issues it skips stay "unsure".
  async function validate(issues: Finding[]) {
    const label = runs[VALIDATOR.id] ? `${VALIDATOR.id} #${runs[VALIDATOR.id] + 1}` : VALIDATOR.id
    const { reviews } = await run(VALIDATOR, VALIDATOR_PROMPT, `Issues to check: ${issues.length}\n\n${issues.map(describe).join('\n\n')}`, ['submit_validation', submitValidation(issues)], label)
    const verdicts = { confirmed: 0, false_positive: 0, unsure: 0 }
    for (const r of reviews) {
      const f = issues.find((f) => f.id === r.finding_id)
      if (!f) continue
      Object.assign(f, { verdict: r.verdict, severity: r.severity, validation: readable(r.reason) })
      verdicts[r.verdict]++
      emit(scanId, label, 'validated', { title: f.title, verdict: r.verdict, reason: r.reason })
    }
    emit(scanId, label, 'verdicts', { ...verdicts, newFindings: 0, rejected: 0 })
  }

  let worked = false // did any specialist finish?
  let failure: unknown

  async function runIteration(round: number, kind: 'lead' | 'brainstormer', reason: string, tasks: Task[]) {
    emit(scanId, 'pipeline', 'round', { round, kind, reason, tasks: tasks.map(({ agent, task }) => ({ agent, task })) })
    const results = await Promise.allSettled(tasks.map(runSpecialist))
    for (const r of results) r.status === 'fulfilled' ? (worked = true) : (failure = r.reason)
    const added = results.flatMap((r) => (r.status === 'fulfilled' ? r.value.added : []))
    if (added.length) await validate(added).catch(() => {}) // the failure is in the log, the issues stay "unsure"
    tasks.forEach((t, i) => {
      const r = results[i]
      const outcome = r.status === 'rejected' ? 'failed: ' + r.reason.message : `${r.value.added.filter((f) => f.verdict === 'confirmed').length} new confirmed. ${r.value.summary}`
      memory.tasks.push({ round, agent: t.agent, task: t.task, outcome })
    })
    updateScan(scanId, { findings })
    const count = (v: string) => added.filter((f) => f.verdict === v).length
    emit(scanId, 'pipeline', 'round_done', { round, confirmed: count('confirmed'), refuted: count('false_positive'), unsure: count('unsure') })
  }

  // The Lead says what is the same problem. Merged findings are kept inside the main one, nothing is deleted.
  async function mergeFindings() {
    const open = rank(findings)
    if (open.length < 2) return
    const list = open.map((f) => (f.package ? `${f.id} | package | ${f.title}` : line(f) + ' | ' + (f.snippet ?? '')))
    const { groups } = await run({ id: LEAD.id, tools: [] }, MERGE_PROMPT, `Find duplicates in these ${open.length} findings.\n\n${list.join('\n')}`, ['merge_duplicates', mergeDuplicates], 'lead merge')
    for (const g of groups) {
      const main = byId.get(g.keep_id)
      if (!main || main.duplicateOf || main.verdict === 'false_positive') continue
      // two versions of a package are two problems: a package is never merged into something else
      const same = open.filter((f) => g.duplicate_ids.includes(f.id) && f !== main && !f.package && !f.duplicateOf && !findings.some((x) => x.duplicateOf === f.id))
      if (!same.length) continue
      for (const f of same) f.duplicateOf = main.id
      main.severity = SEVERITIES.find((s) => [main, ...same].some((f) => f.severity === s))!
      emit(scanId, 'lead merge', 'merged', { title: main.title, count: same.length, reason: g.reason })
    }
  }

  let compactions = 0
  async function brief() {
    const label = 'lead compact' + (compactions ? ' #' + (compactions + 1) : '')
    const done = await compact(memory, (prompt) => run({ id: LEAD.id, tools: [] }, COMPACT_PROMPT, prompt, ['save_notes', saveNotes], label)).catch(() => null)
    if (done) {
      compactions++
      emit(scanId, label, 'compacted', done)
    }
    return known(memory) + '\n\n' + history(memory)
  }

  const unreviewed = (a: (typeof SPECIALISTS)[number]) => findings.filter((f) => a.reviews(f) && !f.verdict).length
  const extensions: Record<string, number> = {}
  for (const f of files) {
    const ext = f.includes('.') ? f.split('.').pop()! : 'other'
    extensions[ext] = (extensions[ext] ?? 0) + 1
  }
  const inventory = [
    `Repository: ${repoUrl}`,
    `Files: ${files.length}. By extension: ${Object.entries(extensions).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([e, n]) => `${e} ${n}`).join(', ')}`,
    `GitHub workflows: ${files.filter((f) => f.startsWith('.github/workflows/')).length}. Dockerfiles: ${files.filter((f) => /(^|\/)Dockerfile/.test(f)).length}. Lock file: ${files.includes('package-lock.json') ? 'yes' : 'no'}.`,
  ].join('\n')
  const waiting = () => `Findings without a verdict: ${SPECIALISTS.map((a) => `${a.id} ${unreviewed(a)}`).join(', ')}`

  // iterations planned by the lead
  let round = 0
  let exhausted = false
  while (round < settings.rounds && !stopped()) {
    const plan = await run(LEAD, LEAD_PROMPT, [`Plan iteration ${round + 1} of ${settings.rounds}.`, inventory, waiting(), await brief()].join('\n\n'), ['plan_iteration', planIteration])
    const tasks = plan.tasks.slice(0, MAX_TASKS)
    // every scanner finding gets a review, also when the lead forgets an area
    for (const a of SPECIALISTS) {
      if (round === 0 && unreviewed(a) && !tasks.some((t) => t.agent === a.id)) tasks.push({ agent: a.id, task: 'Review the scanner findings in your area.', finding_ids: [] })
    }
    if (!tasks.length) {
      exhausted = true
      emit(scanId, 'pipeline', 'exhausted', { reason: plan.reason })
      break
    }
    await runIteration(++round, 'lead', plan.reason, tasks)
    if (plan.exhausted) exhausted = true
    if (exhausted) break
  }

  // the brainstormer always gets one iteration, and more when the lead is out of ideas, until it has none either
  for (let extra = 0; extra < (exhausted ? BRAINSTORM_ROUNDS : 1) && !stopped(); extra++) {
    const answer = await run(BRAINSTORMER, BRAINSTORMER_PROMPT, [inventory, await brief()].join('\n\n'), ['submit_ideas', submitIdeas]).catch(() => null)
    if (!answer) break // the failure is in its log, write the report with what we have
    if (!answer.ideas.length) {
      emit(scanId, 'pipeline', 'exhausted', { reason: 'The Brainstormer has no new ideas either.' })
      break
    }
    await runIteration(++round, 'brainstormer', 'New ideas from the Brainstormer.', answer.ideas.slice(0, MAX_TASKS).map((i) => ({ agent: i.agent, task: i.idea, finding_ids: [] })))
  }
  if (stopped()) emit(scanId, 'pipeline', 'stopped', {})
  if (failure && !worked) throw failure // nothing was reviewed, so no report by agents

  emit(scanId, 'pipeline', 'status', { status: 'reporting', message: 'Merging duplicates, writing the plan and the report' })
  updateScan(scanId, { status: 'reporting' })
  await mergeFindings().catch(() => {}) // the failure is in the log, the list just stays longer
  const confirmed = rank(findings.filter((f) => f.verdict === 'confirmed'))

  const testable = confirmed.filter((f) => f.category === 'code').slice(0, 25)
  const plan = testable.length
    ? await run(PLANNER, PLANNER_PROMPT, `Confirmed findings:\n${testable.map(describe).join('\n')}`, ['submit_plan', submitPlan(testable)]).catch(() => ({ steps: [] }))
    : { steps: [] }

  const top = confirmed.slice(0, 40)
  const counts = (list: Finding[]) => SEVERITIES.map((s) => `${list.filter((f) => f.severity === s).length} ${s}`).join(', ')
  const result = await run(
    { id: LEAD.id, tools: [] },
    REPORT_PROMPT,
    [
      'Write the report.',
      inventory,
      `Confirmed findings: ${confirmed.length} (${counts(confirmed)}). Not sure: ${rank(findings).filter((f) => f.verdict === 'unsure').length}. Not reviewed: ${findings.filter((f) => !f.verdict).length}. False positives: ${findings.filter((f) => f.verdict === 'false_positive').length}.`,
      'Most severe confirmed findings:\n' + top.map((f) => line(f) + (f.reason ? ' | ' + f.reason.slice(0, 300) : '')).join('\n'),
    ].join('\n\n'),
    ['submit_report', submitReport(top)],
    'lead report',
  )

  return {
    risk: rank(findings)[0]?.severity ?? 'none',
    summary: readable(result.summary),
    topRisks: fillTopRisks(
      result.top_risks
        .filter((r) => byId.has(r.finding_id))
        .map((r) => ({ findingId: r.finding_id, title: byId.get(r.finding_id)!.title, why: readable(r.why), fix: readable(r.fix) })),
      findings,
    ),
    nextSteps: result.next_steps.map(readable),
    pentestPlan: plan.steps
      .filter((s) => byId.has(s.finding_id))
      .map((s) => ({ findingId: s.finding_id, endpoint: s.endpoint, parameter: s.parameter, auth: s.auth, check: readable(s.check) })),
    byAgents: true,
  }
}
