import { useState } from 'react'
import type { Meta } from '../api'
import { useApi } from '../hooks'
import { Link } from '../router'
import { ErrorText, Section, Severity } from '../ui'
import { Pipeline } from './Pipeline'
import { NOW_AND_LATER, SystemDesign } from './SystemDesign'

export function HowItWorks() {
  const { data: meta, error } = useApi<Meta>('/meta')
  const [search, setSearch] = useState('')
  if (error) return <ErrorText>{error}</ErrorText>
  if (!meta) return <p className="text-muted">Loading…</p>

  const rules = meta.rules.filter((r) => (r.scanner + r.id + r.title).toLowerCase().includes(search.toLowerCase()))
  return (
    <div className="space-y-10">
      <div>
        <h1 className="mb-2 text-2xl font-semibold">How it works</h1>
        <p className="text-fg-2">It reads the source code and never attacks a running app. See also the <Link to="/agents" className="text-accent hover:underline">list of agents</Link>.</p>
      </div>
      <Section title="Pipeline"><Pipeline meta={meta} /></Section>
      <Section title="System design for many users"><SystemDesign /></Section>
      <Section title="Details">
        <div className="space-y-2">
          <Details title="System design: now and later"><Table head={['Part', 'Now', 'For many users']} rows={NOW_AND_LATER.map(([part, now, later]) => [<b className="font-semibold">{part}</b>, now, later])} /></Details>
          <Details title="Context management"><Table head={['Rule', 'What it means']} rows={meta.context.map((c) => [<b className="font-semibold">{c.name}</b>, c.detail])} /></Details>
          <Details title="Guardrails"><Table head={['Guardrail', 'What it means']} rows={meta.guardrails.map((g) => [<b className="font-semibold">{g.name}</b>, g.detail])} /></Details>
          <Details title="Agent tools"><Table head={['Tool', 'What it does']} rows={meta.tools.map((t) => [<Code>{t.name}</Code>, t.description])} /></Details>
          <Details title="Deterministic scanners"><Table head={['Scanner', 'How it works']} rows={meta.scanners.map((s) => [<b className="font-semibold">{s.name}</b>, s.how])} /></Details>
          <Details title={`Rules (${meta.rules.length})`}>
            <input type="search" aria-label="Search rules" placeholder="Search rules" className="field mb-3 w-60" value={search} onChange={(e) => setSearch(e.target.value)} />
            <Table head={['Severity', 'Rule', 'Scanner', 'Fix']} rows={rules.map((r) => [<Severity value={r.severity} />, <>{r.title}<br /><Code>{r.id}</Code></>, r.scanner, r.fix])} />
          </Details>
        </div>
      </Section>
    </div>
  )
}

const Details = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <details className="panel p-4">
    <summary className="font-medium">{title}</summary>
    <div className="mt-4">{children}</div>
  </details>
)

const Code = ({ children }: { children: string }) => <code className="font-mono text-xs text-muted">{children}</code>

export const Table = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
  <div className="panel overflow-x-auto">
    <table className={head.length === 4 ? 'reading rules min-w-[800px]' : head.length === 3 ? 'reading reference min-w-[720px]' : 'reading reference'}>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
)
