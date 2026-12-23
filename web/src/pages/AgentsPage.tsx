import type { AgentInfo, Meta } from '../api'
import { useApi } from '../hooks'
import { ErrorText, Section, money } from '../ui'

const GROUPS: { title: string; roles: AgentInfo['role'][] }[] = [
  { title: 'Planning', roles: ['lead', 'brainstormer'] },
  { title: 'Specialists', roles: ['specialist'] },
  { title: 'Checking', roles: ['validator', 'planner'] },
  { title: 'Fixing', roles: ['action'] },
]

export function AgentsPage() {
  const { data: meta, error } = useApi<Meta>('/meta')
  if (error) return <ErrorText>{error}</ErrorText>
  if (!meta) return <p className="text-muted">Loading…</p>
  return (
    <div className="space-y-10">
      <h1 className="text-2xl font-semibold">Agents</h1>
      {GROUPS.map((g) => (
        <Section key={g.title} title={g.title}>
          <div className="panel overflow-x-auto">
            <table className="reading min-w-[1060px] table-fixed">
              <thead><tr><th className="w-40">Agent</th><th>Job</th><th className="w-[18%]">Tools</th><th className="w-44">Model</th><th className="w-20 text-right">Runs</th><th className="w-24 text-right">Avg time</th><th className="w-24 text-right">Avg cost</th></tr></thead>
              <tbody>{meta.agents.filter((a) => g.roles.includes(a.role)).map((a) => <Row key={a.id} a={a} stats={meta.agentStats.find((s) => s.agent === a.id)} />)}</tbody>
            </table>
          </div>
        </Section>
      ))}
    </div>
  )
}

const Row = ({ a, stats }: { a: AgentInfo; stats?: Meta['agentStats'][number] }) => (
  <tr>
    <td className="font-semibold text-fg">{a.name}</td>
    <td>
      {a.goal}
      {a.owasp && <div className="mt-1 text-xs text-muted">OWASP {a.owasp}</div>}
      <details className="mt-1">
        <summary className="text-xs text-accent">Instructions</summary>
        <pre className="mt-2 max-h-96 overflow-auto rounded bg-inset p-3 font-mono text-xs leading-5 whitespace-pre-wrap">{a.prompt}</pre>
      </details>
    </td>
    <td className="font-mono text-xs leading-5 text-muted">{a.tools.join(', ')}</td>
    <td className="font-mono text-xs leading-5 text-muted">{a.model}</td>
    <td className="numeric">{stats?.runs ?? 0}{!!stats?.failed && <div className="text-xs text-failed-fg">{stats.failed} failed</div>}</td>
    <td className="numeric">{stats?.seconds ? Math.round(stats.seconds) + ' s' : '—'}</td>
    <td className="numeric">{stats ? money(stats.cost) : '—'}</td>
  </tr>
)
