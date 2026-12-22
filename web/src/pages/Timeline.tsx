import type { AgentInfo } from '../api'
import { runName, type AgentRun, type Round } from '../runs'
import { clock, money } from '../ui'

const LABEL = 130
const WIDTH = 700
const LANE = 28
const HEAD = 20
const STEPS = [5, 10, 15, 30, 60, 120, 300, 600]

type Props = { agents: AgentInfo[]; runs: AgentRun[]; rounds: Round[]; now: number; selected: AgentRun; onSelect: (label: string) => void }

// One lane per agent, one bar per run. The numbers on top mark the start of each iteration.
export function Timeline({ agents, runs, rounds, now, selected, onSelect }: Props) {
  const lanes = agents.filter((a) => runs.some((r) => r.agent === a.id))
  const start = Math.min(...runs.map((r) => Date.parse(r.startedAt)))
  const endOf = (r: AgentRun) => (r.finishedAt ? Date.parse(r.finishedAt) : now)
  const total = Math.max(1000, ...runs.map((r) => endOf(r) - start))
  const x = (ms: number) => LABEL + (ms / total) * (WIDTH - LABEL - 20)
  const step = (STEPS.find((s) => total / 1000 / s <= 7) ?? 1200) * 1000
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step)
  const bottom = HEAD + lanes.length * LANE

  return (
    <svg viewBox={`0 0 ${WIDTH} ${bottom + 24}`} className="w-full text-xs">
      {lanes.map((a, i) => (
        <g key={a.id}>
          {selected.agent === a.id && <rect x={0} y={HEAD + i * LANE} width={WIDTH} height={LANE} rx={4} className="fill-selected" />}
          <text x={6} y={HEAD + i * LANE + 18} className="fill-fg">{a.name}</text>
        </g>
      ))}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={HEAD} y2={bottom} className="stroke-line" />
          <text x={x(t)} y={bottom + 16} textAnchor="middle" className="fill-muted font-mono">{clock(t)}</text>
        </g>
      ))}
      <text x={6} y={13} className="fill-muted">Iteration</text>
      {rounds.map((r) => {
        const at = x(Date.parse(r.at) - start)
        return (
          <g key={r.round}>
            <line x1={at} x2={at} y1={4} y2={bottom} strokeDasharray="2 3" className="stroke-line-strong" />
            <text x={at + 4} y={13} className="fill-fg-2 font-mono">{r.round}</text>
          </g>
        )
      })}
      {runs.map((r) => {
        const from = x(Date.parse(r.startedAt) - start)
        const width = Math.max(3, x(endOf(r) - start) - from - 1)
        const y = HEAD + lanes.findIndex((a) => a.id === r.agent) * LANE
        return (
          <g key={r.label} className="cursor-pointer" onClick={() => onSelect(r.label)}>
            <title>{`${runName(agents, r)}: ${clock(endOf(r) - Date.parse(r.startedAt))}, ${r.toolCalls} tool calls, ${money(r.cost)}, ${r.status}`}</title>
            <rect x={from} y={y} width={width} height={LANE} fill="transparent" />
            <rect x={from} y={y + 9} width={width} height={10} rx={2} className={r.status === 'failed' ? 'fill-failed-fg' : 'fill-accent'} opacity={r.label === selected.label ? 1 : 0.6} />
          </g>
        )
      })}
    </svg>
  )
}
