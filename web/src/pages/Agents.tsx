import { useState } from 'react'
import type { Meta } from '../api'
import { runTitle, type AgentRun, type Round } from '../runs'
import { Empty, Section } from '../ui'
import { AgentGraph } from './AgentGraph'
import { Feed } from './Feed'
import { Rounds } from './Rounds'
import { Timeline } from './Timeline'

type Props = { meta: Meta; runs: AgentRun[]; rounds: Round[]; now: number; scanning: boolean }

export function Agents({ meta, runs, rounds, now, scanning }: Props) {
  const [selected, setSelected] = useState('lead') // a run label
  if (!runs.length) {
    return <div className="panel"><Empty>{scanning && meta.agentsEnabled ? 'The agents start when the scanners finish.' : 'No agents ran in this scan.'}</Empty></div>
  }
  const run = runs.find((r) => r.label === selected) ?? runs[0]
  const agents = meta.agents.filter((a) => a.role !== 'action')
  const own = runs.filter((r) => r.agent === run.agent)
  return (
    <div className="grid gap-8 *:min-w-0 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="space-y-8">
        <Section title="Agents"><AgentGraph agents={agents} runs={runs} now={now} selected={run} onSelect={setSelected} /></Section>
        <Section title="Timeline"><Timeline agents={agents} runs={runs} rounds={rounds} now={now} selected={run} onSelect={setSelected} /></Section>
        {!!rounds.length && <Section title="Iterations"><Rounds rounds={rounds} agents={agents} /></Section>}
      </div>
      <Feed key={run.agent} name={agents.find((a) => a.id === run.agent)?.name ?? run.agent} runs={own} titles={own.map((r) => runTitle(agents, r, rounds))} selected={selected} live={scanning} />
    </div>
  )
}
