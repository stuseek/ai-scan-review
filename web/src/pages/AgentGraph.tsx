import type { AgentInfo } from '../api'
import type { AgentRun } from '../runs'
import { StatusIcon, clock, money, plural } from '../ui'

const W = 172
const H = 80
const GAP = 12
const COLUMN = 236

type Props = { agents: AgentInfo[]; runs: AgentRun[]; now: number; selected: AgentRun; onSelect: (label: string) => void }

// Lead -> specialists -> planner. The nodes come from /api/meta, so new agents appear here by themselves.
export function AgentGraph({ agents, runs, now, selected, onSelect }: Props) {
  const specialists = agents.filter((a) => a.role === 'specialist')
  const height = specialists.length * (H + GAP) - GAP
  const middle = (height - H) / 2
  const place = (a: AgentInfo) =>
    a.role === 'lead' ? { x: 0, y: middle } : a.role === 'planner' ? { x: COLUMN * 2, y: middle } : { x: COLUMN, y: specialists.indexOf(a) * (H + GAP) }
  const ran = (id: string) => runs.some((r) => r.agent === id)
  const edge = (from: AgentInfo, to: AgentInfo) => {
    const a = place(from)
    const b = place(to)
    const x = (a.x + W + b.x) / 2
    return `M${a.x + W} ${a.y + H / 2} H${x} V${b.y + H / 2} H${b.x}`
  }
  const lead = agents.find((a) => a.role === 'lead')!
  const planner = agents.find((a) => a.role === 'planner')!

  return (
    <div className="overflow-x-auto p-0.5">
      <div className="relative" style={{ width: COLUMN * 2 + W, height }}>
        <svg className="absolute inset-0 size-full" aria-hidden>
          {specialists.map((s) => (
            <g key={s.id} fill="none" strokeWidth="1.5">
              <path d={edge(lead, s)} className={ran(s.id) ? 'stroke-accent' : 'stroke-line'} />
              <path d={edge(s, planner)} className={ran(planner.id) && ran(s.id) ? 'stroke-accent' : 'stroke-line'} />
            </g>
          ))}
        </svg>
        {agents.map((a) => {
          const own = runs.filter((r) => r.agent === a.id)
          const last = own.at(-1)
          const { x, y } = place(a)
          return (
            <button key={a.id} disabled={!last} title={a.goal} onClick={() => onSelect(last!.label)}
              className={`absolute flex flex-col justify-between rounded-md border bg-raised p-2.5 text-left text-xs ${selected.agent === a.id ? 'border-accent outline-1 outline-accent' : 'border-line'} ${last ? 'hover:bg-hover' : 'opacity-60'}`}
              style={{ left: x, top: y, width: W, height: H }}>
              <span className="flex w-full items-center justify-between text-[13px] font-semibold">{a.name}<StatusIcon status={last?.status ?? 'queued'} /></span>
              <span className="text-fg-2">{last ? work(own) : 'Not started'}</span>
              <span className="flex w-full justify-between font-mono text-muted">
                {last && <><span>{money(own.reduce((sum, r) => sum + r.cost, 0))}{own.length > 1 && ` · ${own.length} runs`}</span><span>{clock(own.reduce((ms, r) => ms + duration(r, now), 0))}</span></>}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

const duration = (r: AgentRun, now: number) => (r.finishedAt ? Date.parse(r.finishedAt) : now) - Date.parse(r.startedAt)

function work(runs: AgentRun[]) {
  const sum = (pick: (r: AgentRun) => number) => runs.reduce((n, r) => n + pick(r), 0)
  if (!runs.some((r) => r.verdicts)) return plural(sum((r) => r.toolCalls), 'tool call')
  const reviewed = sum((r) => (r.verdicts ? r.verdicts.confirmed + r.verdicts.false_positive + r.verdicts.unsure : 0))
  return `${reviewed} reviewed, ${sum((r) => r.newFindings)} new`
}
