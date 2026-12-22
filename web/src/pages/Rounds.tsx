import type { AgentInfo } from '../api'
import type { Round } from '../runs'

// What was tried in each iteration, and what came out of it.
export const Rounds = ({ rounds, agents }: { rounds: Round[]; agents: AgentInfo[] }) => (
  <ol className="panel divide-y divide-line">
    {rounds.map((r) => (
      <li key={r.round}>
        <details>
          <summary className="flex flex-wrap items-baseline gap-x-3 gap-y-1 p-3 hover:bg-hover">
            <span className="font-mono text-muted">{r.round}</span>
            <span className="font-medium">{r.kind === 'lead' ? 'Lead' : 'Brainstormer'}</span>
            <span className="min-w-0 flex-1 text-fg-2">{r.tasks.map((t) => agents.find((a) => a.id === t.agent)?.name ?? t.agent).join(', ')}</span>
            <span className="text-[13px]">{r.result ? `${r.result.confirmed} confirmed, ${r.result.refuted} refuted${r.result.unsure ? `, ${r.result.unsure} unsure` : ''}` : 'Running…'}</span>
          </summary>
          <div className="space-y-2 px-3 pb-3 pl-9 text-[13px]">
            <p className="text-muted">{r.reason}</p>
            {r.tasks.map((t, i) => <p key={i}><b className="font-semibold">{agents.find((a) => a.id === t.agent)?.name}:</b> {t.task}</p>)}
          </div>
        </details>
      </li>
    ))}
  </ol>
)
