import { useState } from 'react'
import type { Meta } from '../api'
import { useApi } from '../hooks'
import { Link } from '../router'
import { ErrorText, Section, Severity } from '../ui'
import { Pipeline } from './Pipeline'
import { SystemDesign } from './SystemDesign'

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
        <p className="max-w-[80ch] text-fg-2">
          This is a white-box review: it reads the source code and never attacks a running app. Fast rule scanners find candidates.
          Then agents work in iterations: they check each candidate in the code, look for what the rules missed, and try to refute what they found. See the <Link to="/agents" className="text-accent hover:underline">list of agents</Link>.
        </p>
      </div>
      <Section title="Pipeline"><Pipeline meta={meta} /></Section>
      <Section title="How agents work together">
        <p className="mb-3 max-w-[80ch] text-fg-2">
          Agents do not talk to each other. A scan has one shared memory: the app gives each agent the part it needs and saves the answer back.
          Specialists of one iteration work at the same time, so they see each other's results in the next one.
        </p>
        <Table head={['Agent', 'Gets', 'Gives back']} rows={AGENTS.map(([agent, gets, gives]) => [<b className="font-semibold">{agent}</b>, gets, gives])} />
      </Section>
      <Section title="Context management"><Table head={['Rule', 'What it means']} rows={meta.context.map((c) => [<b className="font-semibold">{c.name}</b>, c.detail])} /></Section>
      <Section title="Guardrails"><Table head={['Guardrail', 'What it means']} rows={meta.guardrails.map((g) => [<b className="font-semibold">{g.name}</b>, g.detail])} /></Section>
      <Section title="Agent tools"><Table head={['Tool', 'What it does']} rows={meta.tools.map((t) => [<Code>{t.name}</Code>, t.description])} /></Section>
      <Section title="Scanners"><Table head={['Scanner', 'How it works']} rows={meta.scanners.map((s) => [<b className="font-semibold">{s.name}</b>, s.how])} /></Section>
      <Section title={`Rules (${meta.rules.length})`}>
        <input type="search" aria-label="Search rules" placeholder="Search rules" className="field mb-3 w-60" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Table head={['Severity', 'Rule', 'Scanner', 'Fix']} rows={rules.map((r) => [<Severity value={r.severity} />, <>{r.title}<br /><Code>{r.id}</Code></>, r.scanner, r.fix])} />
      </Section>
      <Section title="System design"><SystemDesign /></Section>
    </div>
  )
}

const Code = ({ children }: { children: string }) => <code className="font-mono text-xs text-muted">{children}</code>

export const Table = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
  <div className="panel overflow-x-auto">
    <table className={head.length === 4 ? 'reading rules min-w-[800px]' : head.length === 3 ? 'reading reference min-w-[720px]' : 'reading reference'}>
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
)

const AGENTS = [
  ['Lead', 'Everything: findings, verdicts, files already read, finished tasks', 'Tasks for the next iteration'],
  ['Specialists', 'Their task, the findings to review, and the code issues that are already known', 'Verdicts and new issues. Each new issue has the exact line, and the app checks that it exists'],
  ['Validator', 'Only the new issues. It reads the code again and tries to prove them wrong', 'Confirmed, false positive or unsure, with a reason'],
  ['Brainstormer', 'The same as the Lead. It takes over when the Lead has no ideas left', 'New tasks, until it has no ideas either or the limit is reached'],
]
