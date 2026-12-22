import type { AgentRun } from '../runs'
import { clock, money } from '../ui'

const LABEL = 130
const WIDTH = 700
const LANE = 28
const STEPS = [5, 10, 15, 30, 60, 120, 300, 600]

type Props = { nameOf: (r: AgentRun) => string; runs: AgentRun[]; now: number; selected: AgentRun; onSelect: (label: string) => void }

export function Timeline({ nameOf, runs, now, selected, onSelect }: Props) {
  const start = Math.min(...runs.map((r) => Date.parse(r.startedAt)))
  const endOf = (r: AgentRun) => (r.finishedAt ? Date.parse(r.finishedAt) : now)
  const total = Math.max(1000, ...runs.map((r) => endOf(r) - start))
  const x = (ms: number) => LABEL + (ms / total) * (WIDTH - LABEL - 20)
  const step = (STEPS.find((s) => total / 1000 / s <= 7) ?? 1200) * 1000
  const ticks = Array.from({ length: Math.floor(total / step) + 1 }, (_, i) => i * step)
  const height = runs.length * LANE

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height + 24}`} className="w-full text-xs">
      {ticks.map((t) => (
        <g key={t}>
          <line x1={x(t)} x2={x(t)} y1={0} y2={height} className="stroke-line" />
          <text x={x(t)} y={height + 16} textAnchor="middle" className="fill-muted font-mono">{clock(t)}</text>
        </g>
      ))}
      {runs.map((r, i) => {
        const from = x(Date.parse(r.startedAt) - start)
        const to = x(endOf(r) - start)
        return (
          <g key={r.label} className="cursor-pointer" onClick={() => onSelect(r.label)}>
            <title>{`${nameOf(r)}: ${clock(endOf(r) - Date.parse(r.startedAt))}, ${r.toolCalls} tool calls, ${money(r.cost)}, ${r.status}`}</title>
            <rect x={0} y={i * LANE} width={WIDTH} height={LANE} rx={4} className={r.label === selected.label ? 'fill-selected' : 'fill-transparent'} />
            <text x={6} y={i * LANE + 18} className="fill-fg">{nameOf(r)}</text>
            <rect x={from} y={i * LANE + 9} width={Math.max(2, to - from)} height={10} rx={2} className={r.status === 'failed' ? 'fill-failed-fg' : 'fill-accent'} opacity={r.status === 'running' ? 0.6 : 1} />
          </g>
        )
      })}
    </svg>
  )
}
