import { useState } from 'react'
import type { Meta } from '../api'
import { runName, type AgentRun } from '../runs'
import { Empty, Section } from '../ui'
import { AgentGraph } from './AgentGraph'
import { Feed } from './Feed'
import { Timeline } from './Timeline'

export function Agents({ meta, runs, now, scanning }: { meta: Meta; runs: AgentRun[]; now: number; scanning: boolean }) {
  const [selected, setSelected] = useState('lead') // a run label
  if (!runs.length) {
    return <div className="panel"><Empty>{scanning && meta.agentsEnabled ? 'The agents start when the scanners finish.' : 'No agents ran in this scan.'}</Empty></div>
  }
  const run = runs.find((r) => r.label === selected) ?? runs[0]
  return (
    <div className="grid gap-8 *:min-w-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-8">
        <Section title="Agents"><AgentGraph agents={meta.agents.filter((a) => a.role !== 'action')} runs={runs} now={now} selected={run} onSelect={setSelected} /></Section>
        <Section title="Timeline"><Timeline nameOf={(r) => runName(meta.agents, r)} runs={runs} now={now} selected={run} onSelect={setSelected} /></Section>
      </div>
      <Feed key={run.label} run={run} name={runName(meta.agents, run)} />
    </div>
  )
}
