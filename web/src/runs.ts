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
  fallback?: string
  error?: string
  events: ScanEvent[]
}

// "Dependencies", or "Dependencies #2" for a re-run
export const runName = (agents: AgentInfo[], run: AgentRun) =>
  [agents.find((a) => a.id === run.agent)?.name ?? run.agent, run.label.match(/#\d+/)?.[0]].filter(Boolean).join(' ')

export function agentRuns(events: ScanEvent[]): AgentRun[] {
  const runs = new Map<string, AgentRun>()
  for (const e of events) {
    if (e.agent === 'pipeline') continue
    let run = runs.get(e.agent)
    if (!run || e.type === 'started') {
      run = { label: e.agent, agent: e.agent.split(' ')[0], status: 'running', startedAt: e.at, inputTokens: 0, outputTokens: 0, cost: 0, toolCalls: 0, newFindings: 0, rejected: 0, events: [] }
      runs.set(e.agent, run)
    }
    run.events.push(e)
    const d = e.data
    if (e.type === 'started') Object.assign(run, { runId: d.runId, agent: d.agent, model: d.model, task: d.task, startedAt: e.at })
    if (e.type === 'usage') Object.assign(run, { inputTokens: d.inputTokens, outputTokens: d.outputTokens, cost: d.cost })
    if (e.type === 'tool_call') run.toolCalls++
    if (e.type === 'new_finding') run.newFindings++
    if (e.type === 'rejected') run.rejected++
    if (e.type === 'verdicts') run.verdicts = { confirmed: d.confirmed, false_positive: d.false_positive, unsure: d.unsure }
    if (e.type === 'fallback') run.fallback = d.to
    if (e.type === 'finished') Object.assign(run, { status: 'done', finishedAt: e.at })
    if (e.type === 'failed') Object.assign(run, { status: 'failed', error: d.message, finishedAt: e.at })
  }
  return [...runs.values()]
}
