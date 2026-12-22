import { useState, type ReactNode } from 'react'
import type { Meta, Scan } from '../api'
import { useApi, useEvents, useNow } from '../hooks'
import { Link } from '../router'
import { agentRuns, type AgentRun } from '../runs'
import { ErrorText, Severity, Status, clock, isRunning, money, repoName } from '../ui'
import { Agents } from './Agents'
import { Findings } from './Findings'
import { Overview } from './Overview'

const Stat = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="border-l border-line pl-4">
    <div className="text-xs text-muted">{label}</div>
    <div className="font-mono font-medium">{children}</div>
  </div>
)

export function ScanPage({ id, url }: { id: string; url: URL }) {
  const events = useEvents(id)
  // load the scan again each time the pipeline moves to the next stage
  const stage = events.filter((e) => e.agent === 'pipeline' && e.type !== 'scanner').length
  const [changes, setChanges] = useState(0) // actions on findings
  const { data: scan, error } = useApi<Scan>('/scans/' + id, stage + changes)
  const { data: meta } = useApi<Meta>('/meta')
  const now = useNow(!!scan && isRunning(scan.status))

  if (error) return <ErrorText>{error}</ErrorText>
  if (!scan || !meta) return <p className="text-muted">Loading…</p>

  const runs = agentRuns(events)
  const isAction = (r: AgentRun) => meta.agents.find((a) => a.id === r.agent)?.role === 'action'
  const reviewRuns = runs.filter((r) => !isAction(r))
  const tab = url.searchParams.get('tab') ?? 'overview'
  const tabs = [
    { id: 'overview', name: 'Overview' },
    { id: 'findings', name: 'Findings', count: scan.findings.length },
    { id: 'agents', name: 'Agents', count: reviewRuns.length },
  ]
  const end = scan.finishedAt ? Date.parse(scan.finishedAt) : now

  return (
    <div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3 pb-3">
        <h1 className="text-2xl font-semibold break-all">{repoName(scan.repoUrl)}</h1>
        <Status value={scan.status} />
        <div className="flex gap-4 md:ml-auto">
          <Stat label="Risk">{scan.report ? <Severity value={scan.report.risk} /> : '—'}</Stat>
          <Stat label="Agent cost">{runs.length ? money(runs.reduce((sum, r) => sum + r.cost, 0)) : '—'}</Stat>
          <Stat label="Time">{clock(end - Date.parse(scan.createdAt))}</Stat>
        </div>
      </div>
      <nav className="mb-6 flex gap-6 border-b border-line">
        {tabs.map((t) => (
          <Link key={t.id} to={`/scans/${id}?tab=${t.id}`} className={`-mb-px flex h-11 items-center gap-2 border-b-2 font-medium ${tab === t.id ? 'border-accent' : 'border-transparent text-fg-2 hover:text-fg'}`}>
            {t.name}
            {!!t.count && <span className="text-xs text-muted">{t.count}</span>}
          </Link>
        ))}
      </nav>
      {scan.error && <div className="mb-6"><ErrorText>Scan failed: {scan.error}</ErrorText></div>}
      {tab === 'overview' && <Overview scan={scan} meta={meta} events={events} runs={reviewRuns} />}
      {tab === 'findings' && <Findings scan={scan} meta={meta} actionRuns={runs.filter(isAction)} onChange={() => setChanges((n) => n + 1)} openId={url.searchParams.get('finding')} />}
      {tab === 'agents' && <Agents meta={meta} runs={reviewRuns} now={now} scanning={isRunning(scan.status)} />}
    </div>
  )
}
