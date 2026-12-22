import { useEffect, useState } from 'react'
import type { Meta } from '../api'
import { useApi } from '../hooks'
import { ErrorText, Section, Severity } from '../ui'
import { Pipeline } from './Pipeline'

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
          Then a lead agent runs specialists that check each candidate in the code and look for what the rules missed.
        </p>
      </div>
      <Section title="Pipeline"><Pipeline meta={meta} /></Section>
      <Section title="One agent run"><Diagram code={AGENT_RUN} theme={theme} /></Section>
      <Section title="Agents">
        <Table head={['Agent', 'What it does', 'OWASP Top 10', 'Tools', 'Model']}
          rows={meta.agents.map((a) => [<b className="font-semibold">{a.name}</b>, a.goal, a.owasp || '—', <Code>{a.tools.join(', ')}</Code>, <Code>{a.model}</Code>])} />
      </Section>
      <Section title="Guardrails"><Table head={['Guardrail', 'What it means']} rows={meta.guardrails.map((g) => [<b className="font-semibold">{g.name}</b>, g.detail])} /></Section>
      <Section title="Agent tools"><Table head={['Tool', 'What it does']} rows={meta.tools.map((t) => [<Code>{t.name}</Code>, t.description])} /></Section>
      <Section title="Scanners"><Table head={['Scanner', 'How it works']} rows={meta.scanners.map((s) => [<b className="font-semibold">{s.name}</b>, s.how])} /></Section>
      <Section title={`Rules (${meta.rules.length})`}>
        <input type="search" aria-label="Search rules" placeholder="Search rules" className="field mb-3 w-60" value={search} onChange={(e) => setSearch(e.target.value)} />
        <Table head={['Severity', 'Rule', 'Scanner', 'Fix']} rows={rules.map((r) => [<Severity value={r.severity} />, <>{r.title}<br /><Code>{r.id}</Code></>, r.scanner, r.fix])} />
      </Section>
    </div>
  )
}

const Code = ({ children }: { children: string }) => <code className="font-mono text-xs text-fg-2">{children}</code>

const Table = ({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) => (
  <div className="panel overflow-x-auto">
    <table className="w-full min-w-[640px]">
      <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
      <tbody>{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>
)

const AGENT_RUN = `sequenceDiagram
  participant L as Lead
  participant A as Specialist
  participant T as Read-only tools
  participant V as Evidence check
  L->>A: task and scanner findings
  loop until it submits results
    A->>T: read_file, grep, list_routes
    T-->>A: code with secrets masked
  end
  A->>V: verdicts and new issues
  V-->>V: drop issues whose line is not in the repo
  V->>L: summary and confirmed findings`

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
