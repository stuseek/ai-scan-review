import type { AgentInfo } from '../api'
import type { AgentRun } from '../runs'
import { StatusIcon, clock, money, plural } from '../ui'

const W = 146
const H = 80
const GAP = 12
const COLUMN = 170

type Props = { agents: AgentInfo[]; runs: AgentRun[]; now: number; selected: AgentRun; onSelect: (label: string) => void }

// Lead and Brainstormer -> specialists -> validator -> planner.
// The nodes come from /api/meta, so new agents appear here by themselves.
export function AgentGraph({ agents, runs, now, selected, onSelect }: Props) {
  const specialists = agents.filter((a) => a.role === 'specialist')
  const byRole = (role: AgentInfo['role']) => agents.find((a) => a.role === role)!
  const height = specialists.length * (H + GAP) - GAP
  const middle = (height - H) / 2
  const place = (a: AgentInfo) => {
    if (a.role === 'specialist') return { x: COLUMN, y: specialists.indexOf(a) * (H + GAP) }
    if (a.role === 'brainstormer') return { x: 0, y: middle + H + GAP * 3 }
    return { x: { lead: 0, validator: 2, planner: 3 }[a.role as 'lead'] * COLUMN, y: middle }
  }
  const ran = (a: AgentInfo) => runs.some((r) => r.agent === a.id)
  const color = (...ends: AgentInfo[]) => (ends.every(ran) ? 'stroke-accent' : 'stroke-line')
  const edge = (from: AgentInfo, to: AgentInfo) => {
    const a = place(from)
    const b = place(to)
    const x = (a.x + W + b.x) / 2
    return `M${a.x + W} ${a.y + H / 2} H${x} V${b.y + H / 2} H${b.x}`
  }
  const [lead, brainstormer, validator, planner] = [byRole('lead'), byRole('brainstormer'), byRole('validator'), byRole('planner')]

  return (
    <div className="overflow-x-auto p-0.5">
      <div className="relative" style={{ width: COLUMN * 3 + W, height }}>
        <svg className="absolute inset-0 size-full" aria-hidden>
          {specialists.map((s) => (
            <g key={s.id} fill="none" strokeWidth="1.5">
              <path d={edge(lead, s)} className={color(lead, s)} />
              <path d={edge(s, validator)} className={color(s, validator)} />
            </g>
          ))}
          <g fill="none" strokeWidth="1.5">
            <path d={edge(validator, planner)} className={color(validator, planner)} />
            <path d={`M${W / 2} ${middle + H} V${middle + H + GAP * 3}`} className={color(lead, brainstormer)} />
          </g>
        </svg>
        {agents.map((a) => {
          const own = runs.filter((r) => r.agent === a.id)
          const last = own.at(-1)
          const { x, y } = place(a)
          return (
            <button key={a.id} disabled={!last} title={a.goal} onClick={() => onSelect((last!.status === 'running' ? last! : own[0]).label)}
              className={`absolute flex flex-col justify-between rounded-md border bg-raised p-2.5 text-left text-xs ${selected.agent === a.id ? 'border-accent outline-1 outline-accent' : 'border-line'} ${last ? 'hover:bg-hover' : 'opacity-60'}`}
              style={{ left: x, top: y, width: W, height: H }}>
              <span className="flex w-full items-center justify-between text-[13px] font-semibold">{a.name}<StatusIcon status={last?.status ?? 'queued'} /></span>
              <span className="text-fg-2">{last ? work(own) : (a.role === 'brainstormer' ? 'Not needed yet' : 'Not started')}</span>
              <span className="flex w-full justify-between font-mono text-muted">
                {last && <><span>{money(own.reduce((sum, r) => sum + r.cost, 0))}{own.length > 1 && ` ×${own.length}`}</span><span>{clock(own.reduce((ms, r) => ms + duration(r, now), 0))}</span></>}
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
