import { useState } from 'react'
import type { Meta, ScanSummary } from '../api'
import { useApi } from '../hooks'
import { Link } from '../router'
import { Crumbs, ErrorText, Section, Severity, Status, clock, isRunning, money, repoName, usePages } from '../ui'
import { ScanForm } from './ScanForm'

export function ProjectPage({ name }: { name: string }) {
  const { data, error } = useApi<ScanSummary[]>('/scans')
  const { data: meta } = useApi<Meta>('/meta')
  const [rescan, setRescan] = useState(false)
  const scans = (data ?? []).filter((s) => repoName(s.repoUrl).toLowerCase() === name.toLowerCase())
  const { shown, pager } = usePages(scans, 20)
  if (error) return <ErrorText>{error}</ErrorText>
  if (!data || !meta) return <p className="text-muted">Loading…</p>
  if (!scans.length) return <ErrorText>No scans of {name} yet.</ErrorText>

  const done = scans.find((s) => s.status === 'done')
  const active = scans.find((s) => isRunning(s.status))
  return (
    <div className="space-y-8">
      <div>
        <Crumbs items={[{ name: 'Projects', to: '/' }, { name: repoName(scans[0].repoUrl) }]} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold break-all">{repoName(scans[0].repoUrl)}</h1>
          {done?.risk && <Severity value={done.risk} />}
          <span className="flex gap-2 md:ml-auto">
            <a className="btn" href={scans[0].repoUrl} target="_blank" rel="noreferrer">Open on GitHub</a>
            {active
              ? <Link className="btn btn-primary" to={'/scans/' + active.id}>View running scan</Link>
              : <button className="btn btn-primary" aria-expanded={rescan} onClick={() => setRescan(!rescan)}>Rescan</button>}
          </span>
        </div>
      </div>

      {rescan && (
        <div className="panel space-y-4 p-4">
          <p className="max-w-[80ch] text-fg-2">The Lead gets everything found before, with the verdicts and your marks. Agents review only what is new, then look further.</p>
          <ScanForm repoUrl={scans[0].repoUrl} agents={meta.agentsEnabled} />
        </div>
      )}

      {done && (
        <Section title="Latest result">
          <div className="panel flex flex-wrap items-center gap-x-10 gap-y-4 p-4">
            {[['Open findings', done.stats?.open], ...(done.number > 1 ? [['New in this scan', done.stats?.new], ['Fixed since the scan before', done.stats?.fixed]] : [])].map(([label, value]) => (
              <div key={label}>
                <div className="text-xs text-muted">{label}</div>
                <div className="font-mono text-2xl leading-8 font-medium">{value}</div>
              </div>
            ))}
            <span className="flex gap-2 md:ml-auto">
              <Link className="btn" to={'/scans/' + done.id}>Report of scan #{done.number}</Link>
              <Link className="btn" to={`/scans/${done.id}?tab=findings`}>Findings</Link>
            </span>
          </div>
        </Section>
      )}

      <Section title="Scans">
        <div className="panel overflow-x-auto">
          <table className="min-w-[940px] whitespace-nowrap">
            <thead><tr><th>Scan</th><th>Status</th><th>Risk</th><th className="text-right">Open</th><th className="text-right">New</th><th className="text-right">Fixed</th><th className="text-right">Iterations</th><th className="text-right">Time</th><th className="text-right">Cost</th><th>Started</th></tr></thead>
            <tbody>
              {shown.map((s) => (
                <tr key={s.id}>
                  <td><Link to={'/scans/' + s.id} className="text-sm font-semibold text-accent hover:underline">Scan #{s.number}</Link></td>
                  <td><Status value={s.status} /></td>
                  <td>{s.risk ? <Severity value={s.risk} /> : '—'}</td>
                  <td className="numeric">{s.stats?.open ?? '—'}</td>
                  <td className="numeric">{s.number > 1 && s.stats ? s.stats.new : '—'}</td>
                  <td className="numeric">{s.number > 1 && s.stats ? s.stats.fixed : '—'}</td>
                  <td className="numeric">{s.settings.rounds}</td>
                  <td className="numeric">{s.finishedAt ? clock(Date.parse(s.finishedAt) - Date.parse(s.createdAt)) : '—'}</td>
                  <td className="numeric">{s.cost ? money(s.cost) : '—'}</td>
                  <td className="whitespace-nowrap text-muted">{new Date(s.createdAt).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {pager}
        </div>
      </Section>
    </div>
  )
}
