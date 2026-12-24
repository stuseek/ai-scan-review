import type { AgentInfo, ScanEvent } from './api'

// One agent run as the UI sees it, rebuilt from the event stream.
export type AgentRun = {
  label: string // "injection", or "dependencies #2" for a re-run
  agent: string
  runId?: number
  model?: string
  task?: string
  status: 'running' | 'done' | 'failed'
  startedAt: string
  finishedAt?: string
  inputTokens: number
  outputTokens: number
  cost: number
  toolCalls: number
  newFindings: number
  rejected: number
  verdicts?: { confirmed: number; false_positive: number; unsure: number }
  error?: string
  events: ScanEvent[]
}

// "Dependencies", or "Dependencies #2" for a re-run
export const runName = (agents: AgentInfo[], run: AgentRun) =>
  [agents.find((a) => a.id === run.agent)?.name ?? run.agent, run.label.match(/report|merge|compact|#\d+/)?.[0]].filter(Boolean).join(' ')

// What a run was for: "Iteration 3", or a job after the iterations.
export function runTitle(agents: AgentInfo[], run: AgentRun, rounds: Round[]) {
  const job = run.label.match(/report|merge|compact/)?.[0]
  if (job) return { report: 'Report', merge: 'Merge duplicates', compact: 'Shorten the history' }[job]!
  const role = agents.find((a) => a.id === run.agent)?.role
  if (role === 'planner') return 'After the iterations'
  const started = rounds.filter((r) => r.at <= run.startedAt).length
  return `Iteration ${role === 'lead' || role === 'brainstormer' ? started + 1 : started}` // these two plan the next one
}

export function agentRuns(events: ScanEvent[]): AgentRun[] {
  const runs: AgentRun[] = []
  const current = new Map<string, AgentRun>() // by label: Fixer and Verifier can run again with the same one
  for (const e of events) {
    if (e.agent === 'pipeline') continue
    let run = current.get(e.agent)
    if (!run || e.type === 'started') {
      run = { label: e.agent, agent: e.agent.split(' ')[0], status: 'running', startedAt: e.at, inputTokens: 0, outputTokens: 0, cost: 0, toolCalls: 0, newFindings: 0, rejected: 0, events: [] }
      runs.push(run)
      current.set(e.agent, run)
    }
    run.events.push(e)
    const d = e.data
    if (e.type === 'started') Object.assign(run, { runId: d.runId, agent: d.agent, model: d.model, task: d.task, startedAt: e.at })
    if (e.type === 'usage') Object.assign(run, { inputTokens: d.inputTokens, outputTokens: d.outputTokens, cost: d.cost })
    if (e.type === 'tool_call') run.toolCalls++
    if (e.type === 'new_finding') run.newFindings++
    if (e.type === 'rejected') run.rejected++
    if (e.type === 'verdicts') run.verdicts = { confirmed: d.confirmed, false_positive: d.false_positive, unsure: d.unsure }
    if (e.type === 'finished') Object.assign(run, { status: 'done', finishedAt: e.at })
    if (e.type === 'failed') Object.assign(run, { status: 'failed', error: d.message, finishedAt: e.at })
  }
  return runs
}

export type Round = {
  round: number
  kind: 'lead' | 'brainstormer'
  reason: string
  at: string
  tasks: { agent: string; task: string }[]
  result?: { confirmed: number; refuted: number; unsure: number }
}

export function scanRounds(events: ScanEvent[]): Round[] {
  const done = events.filter((e) => e.type === 'round_done')
  return events
    .filter((e) => e.type === 'round')
    .map((e) => ({ ...(e.data as Round), at: e.at, result: done.find((d) => d.data.round === e.data.round)?.data as Round['result'] }))
}
