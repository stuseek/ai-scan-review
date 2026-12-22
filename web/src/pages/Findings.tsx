import { Fragment, useEffect, useState } from 'react'
import { SEVERITIES } from '../../../server/types'
import type { Finding, Meta, Scan } from '../api'
import type { AgentRun } from '../runs'
import { Empty, Severity, usePages } from '../ui'
import { FindingActions } from './FindingActions'

const VERDICTS: Record<string, string> = { confirmed: 'Confirmed', false_positive: 'False positive', unsure: 'Unsure', none: 'Not reviewed' }
const verdictOf = (f: Finding) => f.verdict ?? 'none'
const CATEGORIES = ['secret', 'code', 'dependency', 'ci'] // order inside one severity
const NO_FILTERS = { text: '', severity: '', category: '', verdict: '', source: '', state: '' }

type Props = { scan: Scan; meta: Meta; actionRuns: AgentRun[]; onChange: () => void; openId: string | null; state: string }

export function Findings({ scan, meta, actionRuns, onChange, openId, state }: Props) {
  const [filters, setFilters] = useState({ ...NO_FILTERS, state })
  const [open, setOpen] = useState(openId)
  const agentName = (id?: string) => meta.agents.find((a) => a.id === id?.split(' ')[0])?.name ?? id

  useEffect(() => {
    if (openId) document.getElementById(openId)?.scrollIntoView({ block: 'center' })
  }, [openId])

  const select = (key: 'severity' | 'category' | 'verdict' | 'source' | 'state', options: string[], label = (v: string) => v) => (
    <select aria-label={key} className="field capitalize" value={filters[key]} onChange={(e) => change({ [key]: e.target.value })}>
      <option value="">Any {key}</option>
      {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
    </select>
  )

  const matching = scan.findings
    .filter((f) =>
      (!filters.severity || f.severity === filters.severity) &&
      (!filters.category || f.category === filters.category) &&
      (!filters.verdict || verdictOf(f) === filters.verdict) &&
      (!filters.state || (f.known ? 'known' : 'new') === filters.state) &&
      (!filters.source || (f.foundBy ? 'agent' : 'scanner') === filters.source) &&
      (f.title + ' ' + f.file).toLowerCase().includes(filters.text.toLowerCase()))
    .sort((a, b) =>
      Number(a.verdict === 'false_positive') - Number(b.verdict === 'false_positive') ||
      SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity) ||
      CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category))
  const { shown, pager, setPage } = usePages(matching, 25, matching.findIndex((f) => f.id === openId))
  const change = (next: Partial<typeof filters>) => {
    setFilters({ ...filters, ...next })
    setPage(0)
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <input aria-label="Search" type="search" placeholder="Search title or file" className="field w-60" value={filters.text} onChange={(e) => change({ text: e.target.value })} />
        {select('severity', SEVERITIES)}
        {select('category', [...new Set(scan.findings.map((f) => f.category))])}
        {select('verdict', Object.keys(VERDICTS), (v) => VERDICTS[v])}
        {select('source', ['scanner', 'agent'])}
        {scan.number > 1 && select('state', ['new', 'known'])}
        <span className="ml-auto text-muted">{matching.length} of {scan.findings.length}</span>
      </div>
      <div className="panel overflow-x-auto">
        {pager}
        <table className="w-full min-w-[860px]">
          <thead><tr><th>Severity</th><th>Finding</th><th>Location</th><th>Category</th><th>Verdict</th><th>Found by</th></tr></thead>
          <tbody>
            {shown.map((f) => (
              <Fragment key={f.id}>
                <tr id={f.id} onClick={() => setOpen(open === f.id ? null : f.id)} className={`cursor-pointer ${open === f.id ? 'bg-selected' : 'hover:bg-hover'}`}>
                  <td><Severity value={f.severity} /></td>
                  <td><button aria-expanded={open === f.id} className="text-left font-medium">{f.title}</button>{scan.number > 1 && !f.known && <span className="ml-2 rounded-[2px] bg-running-bg px-1.5 text-xs text-running-fg">New</span>}</td>
                  <td className="font-mono text-xs break-all">{f.file}{f.line ? ':' + f.line : ''}</td>
                  <td>{f.category}</td>
                  <td className="whitespace-nowrap">{VERDICTS[verdictOf(f)]}{f.reviewedBy === 'user' && ' (you)'}{f.recheck?.verdict === 'fixed' ? ', now fixed' : f.patch?.prUrl ? ', PR open' : f.patch ? ', fix ready' : ''}</td>
                  <td className="whitespace-nowrap">{f.foundBy ? agentName(f.foundBy) + ' agent' : 'Scanner'}</td>
                </tr>
                {open === f.id && <tr><td colSpan={6} className="bg-inset">
                  <Details f={f} reviewer={agentName(f.reviewedBy)} />
                  {scan.status === 'done' && <FindingActions scan={scan} f={f} meta={meta} runs={actionRuns.filter((r) => r.label.endsWith(' ' + f.id))} onChange={onChange} />}
                </td></tr>}
              </Fragment>
            ))}
          </tbody>
        </table>
        {!shown.length && (
          <Empty>
            {scan.findings.length ? 'No findings match these filters.' : 'No findings.'}
            {scan.findings.length > 0 && <button className="btn" onClick={() => change(NO_FILTERS)}>Clear filters</button>}
          </Empty>
        )}
        {pager}
      </div>
    </div>
  )
}

const Details = ({ f, reviewer }: { f: Finding; reviewer?: string }) => (
  <div className="max-w-[100ch] space-y-3 pt-1 pb-3">
    {f.snippet && (
      <pre className="overflow-x-auto border-l-3 border-accent bg-surface px-3 py-2 font-mono text-xs leading-5"><span className="mr-4 text-muted select-none">{f.line}</span>{f.snippet}</pre>
    )}
    {f.package && <p className="text-fg-2">{f.package.direct ? 'Direct' : 'Transitive'} {f.package.dev ? 'dev' : 'production'} dependency</p>}
    {f.details && <p className="whitespace-pre-wrap text-fg-2">{f.details}</p>}
    {f.reason && <p><b className="font-semibold">{f.reviewedBy === 'user' ? 'Reason' : reviewer + ' agent'}:</b> {f.reason}</p>}
    {f.validation && <p><b className="font-semibold">Validator:</b> {f.validation}</p>}
    <p><b className="font-semibold">Fix:</b> {f.fix}</p>
  </div>
)
