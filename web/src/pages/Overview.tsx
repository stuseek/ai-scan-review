import type { Meta, Scan, ScanEvent } from '../api'
import { Link } from '../router'
import { runName, type AgentRun, type Round } from '../runs'
import { Section, Severity, StatusIcon, plural, usePages } from '../ui'
import { Rounds } from './Rounds'

export function Overview({ scan, meta, events, runs, rounds }: { scan: Scan; meta: Meta; events: ScanEvent[]; runs: AgentRun[]; rounds: Round[] }) {
  // the user can mark a finding as false positive after the report is written
  const isOpen = (id: string) => scan.findings.find((f) => f.id === id)?.verdict !== 'false_positive'
  const plan = usePages((scan.report?.pentestPlan ?? []).filter((p) => isOpen(p.findingId)), 10)
  const { report } = scan
  if (!report) return <Progress meta={meta} events={events} runs={runs} rounds={rounds} />

  const finding = (id: string) => scan.findings.find((f) => f.id === id)
  const findingUrl = (id: string) => `/scans/${scan.id}?tab=findings&finding=${id}`

  return (
    <div className="space-y-8 wrap-anywhere">
      <div className="grid gap-8 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-8">
          <Section title="Summary">
            {!report.byAgents && <p className="mb-2 font-medium">The lead agent did not write this report: it is built from the findings by rules.</p>}
            <p className="max-w-[80ch] text-fg-2">{report.summary}</p>
          </Section>
          <Section title="Fix first">
            <ol className="panel divide-y divide-line">
              {report.topRisks.filter((r) => isOpen(r.findingId)).map((r, i) => (
                <li key={r.findingId} className="flex gap-4 p-4">
                  <span className="font-mono text-muted">{i + 1}</span>
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={findingUrl(r.findingId)} className="font-semibold text-accent hover:underline">{r.title}</Link>
                      <Severity value={finding(r.findingId)?.severity ?? 'none'} />
                    </div>
                    <p className="text-fg-2">{r.why}</p>
                    <p><b className="font-semibold">Fix:</b> {r.fix}</p>
                  </div>
                </li>
              ))}
              {!report.topRisks.length && <li className="p-4 text-muted">No risks to fix.</li>}
            </ol>
          </Section>
        </div>
        <div className="space-y-8">
          {scan.number > 1 && <Changes scan={scan} />}
          <Section title="From scan to result"><Funnel scan={scan} runs={runs} /></Section>
          <Section title="Next steps">
            <ol className="list-decimal space-y-2 pl-5 text-fg-2">{report.nextSteps.map((s) => <li key={s}>{s}</li>)}</ol>
          </Section>
        </div>
      </div>

      {report.pentestPlan.length > 0 && (
        <Section title="Pentest plan">
          <p className="mb-3 text-muted">Where to test each confirmed issue in the running app, and what must be true after the fix.</p>
          <div className="panel overflow-x-auto">
            <table className="reading min-w-[1000px] table-fixed">
              <thead><tr><th className="w-[14%]">Endpoint</th><th className="w-[17%]">Parameter</th><th className="w-[11%]">Login</th><th className="w-[36%]">Check after the fix</th><th>Finding</th></tr></thead>
              <tbody>
                {plan.shown.map((p, i) => (
                  <tr key={i}>
                    <td className="font-mono text-xs leading-5 font-medium text-fg">{p.endpoint}</td>
                    <td className="font-mono text-xs leading-5">{p.parameter}</td>
                    <td className="text-muted">{p.auth}</td>
                    <td className="text-fg-2">{p.check}</td>
                    <td><Link to={findingUrl(p.findingId)} className="text-accent hover:underline">{finding(p.findingId)?.title}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {plan.pager}
          </div>
        </Section>
      )}
    </div>
  )
}

function Funnel({ scan, runs }: { scan: Scan; runs: AgentRun[] }) {
  const scanner = scan.findings.filter((f) => !f.foundBy)
  const count = (verdict?: string) => scanner.filter((f) => f.verdict === verdict).length
  const byAgents = (verdict: string) => scan.findings.filter((f) => f.foundBy && f.verdict === verdict).length
  const rows = [
    { name: 'Scanner findings', value: scanner.length },
    { name: 'Confirmed', value: count('confirmed'), sub: true },
    { name: 'False positive', value: count('false_positive'), sub: true },
    { name: 'Unsure', value: count('unsure'), sub: true },
    { name: 'Not reviewed', value: count(undefined), sub: true },
    { name: 'Found by agents', value: scan.findings.length - scanner.length },
    { name: 'Confirmed', value: byAgents('confirmed'), sub: true },
    { name: 'Refuted by the Validator', value: byAgents('false_positive'), sub: true },
    { name: 'Unsure', value: byAgents('unsure'), sub: true },
    { name: 'Merged as duplicates', value: scan.findings.filter((f) => f.duplicateOf).length },
    { name: 'Dropped: no such line, or duplicate', value: runs.reduce((sum, r) => sum + r.rejected, 0) },
  ]
  const max = Math.max(1, ...rows.map((r) => r.value))
  return (
    <dl className="space-y-3">
      {rows.map((r, i) => (
        <div key={i}>
          <div className="flex justify-between">
            <dt className={r.sub ? 'pl-4 text-fg-2' : 'font-medium'}>{r.name}</dt>
            <dd className="font-mono font-medium">{r.value}</dd>
          </div>
          <div className="mt-1 h-1.5 rounded-r-[4px] bg-accent" style={{ width: `${(r.value / max) * 100}%` }} />
        </div>
      ))}
    </dl>
  )
}

// Compared with the previous scan of the same project.
function Changes({ scan }: { scan: Scan }) {
  const fresh = scan.findings.filter((f) => !f.known && !f.duplicateOf && f.verdict !== 'false_positive')
  return (
    <Section title="Since the last scan">
      <p className="text-fg-2">
        <Link to={`/scans/${scan.id}?tab=findings&state=new`} className="text-accent hover:underline">{fresh.length} new</Link>, {scan.fixed.length} fixed, {scan.findings.filter((f) => f.known && !f.duplicateOf).length} already known.
      </p>
      {!!scan.fixed.length && (
        <details className="mt-2">
          <summary>Fixed findings</summary>
          <ul className="mt-1 list-disc space-y-1 pl-5 text-[13px] text-fg-2">{scan.fixed.map((f) => <li key={f.id}>{f.title}{!f.package && ` (${f.file})`}</li>)}</ul>
        </details>
      )}
    </Section>
  )
}

function Progress({ meta, events, runs, rounds }: { meta: Meta; events: ScanEvent[]; runs: AgentRun[]; rounds: Round[] }) {
  const pipeline = events.filter((e) => e.agent === 'pipeline')
  const ended = pipeline.some((e) => e.type === 'done' || e.type === 'failed')
  const stages = pipeline.filter((e) => e.type === 'status')
  return (
    <div className="space-y-8">
    <Section title="Progress">
      <ol className="panel divide-y divide-line">
        {stages.map((s, i) => (
          <li key={s.id} className="p-4">
            <div className="flex items-center gap-3 font-medium">
              <StatusIcon status={i < stages.length - 1 ? 'done' : ended ? 'failed' : 'running'} />
              {s.data.message}
            </div>
            <ul className="mt-1 pl-6 text-fg-2">
              {s.data.status === 'scanning' && pipeline.filter((e) => e.type === 'scanner').map((e) => (
                <li key={e.id}>{meta.scanners.find((s) => s.id === e.data.name)?.name ?? e.data.name}: {plural(e.data.findings, 'finding')} in {(e.data.ms / 1000).toFixed(1)} s</li>
              ))}
              {s.data.status === 'reviewing' && runs.filter((r) => r.status === 'running').map((r) => (
                <li key={r.label} className="flex items-center gap-2"><StatusIcon status={r.status} /> {runName(meta.agents, r)}: {plural(r.toolCalls, 'tool call')}</li>
              ))}
            </ul>
          </li>
        ))}
        {!stages.length && <li className="p-4 text-muted">Waiting for the first step…</li>}
      </ol>
    </Section>
    {!!rounds.length && <Section title="Iterations"><Rounds rounds={rounds} agents={meta.agents} /></Section>}
    </div>
  )
}
