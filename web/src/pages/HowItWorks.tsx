import { useEffect, useState } from 'react'
import type { Meta } from '../api'
import { useApi } from '../hooks'
import { Link } from '../router'
import { ErrorText, Section, Severity } from '../ui'
import { Pipeline } from './Pipeline'
import { SystemDesign } from './SystemDesign'

export function HowItWorks({ theme }: { theme: string }) {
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
      <Section title="One iteration"><Diagram code={ITERATION} theme={theme} /></Section>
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

const ITERATION = `sequenceDiagram
  participant L as Lead or Brainstormer
  participant M as Shared memory
  participant S as Specialists
  participant T as Read-only tools
  participant V as Validator
  M->>L: findings, verdicts, finished tasks
  L->>S: up to 5 tasks, all at once
  loop until each one submits results
    S->>T: read_file, grep, list_routes
    T-->>S: code with secrets masked
  end
  S->>V: new issues whose line really exists
  V->>T: reads the code again
  V->>M: confirmed, refuted or unsure
  M->>L: next iteration`

function Diagram({ code, theme }: { code: string; theme: string }) {
  const [svg, setSvg] = useState('')
  useEffect(() => {
    let current = true
    async function draw() {
      const { default: mermaid } = await import('mermaid') // big library, loaded only on this page
      const color = (name: string) => getComputedStyle(document.documentElement).getPropertyValue('--' + name).trim()
      mermaid.initialize({
        startOnLoad: false,
        sequence: { mirrorActors: false },
        theme: 'base',
        themeVariables: {
          darkMode: theme === 'dark', fontFamily: 'IBM Plex Sans', fontSize: '14px', background: color('surface'),
          primaryColor: color('raised'), primaryTextColor: color('fg'), primaryBorderColor: color('line-strong'), lineColor: color('line-strong'),
          clusterBkg: color('inset'), clusterBorder: color('line'), edgeLabelBackground: color('surface'), textColor: color('fg'),
          signalColor: color('fg-2'), signalTextColor: color('fg'), labelBoxBkgColor: color('raised'), labelTextColor: color('fg'), loopTextColor: color('fg'),
        },
      })
      const result = await mermaid.render('diagram-' + Math.random().toString(36).slice(2), code)
      if (current) setSvg(result.svg)
    }
    draw()
    return () => { current = false }
  }, [code, theme])
  return <div className="panel flex min-h-40 justify-center overflow-x-auto p-4 [&>svg]:h-auto [&>svg]:w-full" dangerouslySetInnerHTML={{ __html: svg }} />
}
