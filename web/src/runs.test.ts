import { expect, it } from 'vitest'
import { agentRuns } from './runs'

it('keeps every run, also when an agent runs again with the same label', () => {
  const event = (id: number, type: string, data = {}) => ({ id, scanId: 's', agent: 'fixer f1', type, data, at: '2026-01-01T00:00:00Z' })
  const runs = agentRuns([event(1, 'started', { runId: 1 }), event(2, 'finished'), event(3, 'started', { runId: 2 }), event(4, 'tool_call')])
  expect(runs.map((r) => [r.runId, r.status, r.toolCalls])).toEqual([[1, 'done', 0], [2, 'running', 1]])
})
