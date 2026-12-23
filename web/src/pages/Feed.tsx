import { useEffect, useRef, type ReactNode } from 'react'
import type { ScanEvent } from '../api'
import type { AgentRun } from '../runs'
import { Empty, Severity, StatusIcon, clock, money, plural } from '../ui'

type Props = { name: string; runs: AgentRun[]; titles?: string[]; selected?: string; live: boolean }

// Everything one agent did, run after run. "selected" is the label of the run to scroll to.
export function Feed({ name, runs, titles, selected, live }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const last = runs.at(-1)!
  const follow = useRef(live) // stop following when the user scrolls up
  const sum = (pick: (r: AgentRun) => number) => runs.reduce((n, r) => n + pick(r), 0)
  const steps = sum((r) => r.events.length)

  useEffect(() => {
    const at = runs.findIndex((r) => r.label === selected)
    if (at >= 0) box.current!.scrollTop = (box.current!.children[at] as HTMLElement).offsetTop
  }, [selected])
  useEffect(() => {
    if (follow.current) box.current!.scrollTop = box.current!.scrollHeight
  }, [steps])

  return (
    <section className="panel flex max-h-[calc(100vh-2rem)] flex-col self-start xl:sticky xl:top-4">
      <header className="space-y-1 border-b border-line p-4">
        <div className="flex items-center gap-2">
          <StatusIcon status={last.status} />
          <h2 className="text-[15px] font-semibold">{name}</h2>
          {runs.length > 1 && <span className="text-muted">{runs.length} runs</span>}
        </div>
        <p className="font-mono text-xs text-muted">
          {last.model} · {sum((r) => r.inputTokens).toLocaleString('en')} in / {sum((r) => r.outputTokens).toLocaleString('en')} out · {money(sum((r) => r.cost))}
        </p>
      </header>
      <div ref={box} className="relative overflow-y-auto text-[13px]"
        onScroll={(e) => { const el = e.currentTarget; follow.current = live && el.scrollHeight - el.scrollTop - el.clientHeight < 40 }}>
        {runs.map((run, i) => <Run key={run.label} run={run} title={titles?.[i]} />)}
      </div>
    </section>
  )
}

function Run({ run, title = 'Steps' }: { run: AgentRun; title?: string }) {
  // the header already shows tokens and status
  const events = run.events.filter((e) => !['usage', 'finished'].includes(e.type) && e.data.output !== 'Saved.')
  return (
    <section>
      <header className="sticky top-0 z-10 flex items-center gap-2 border-b border-line bg-raised px-4 py-2">
        <StatusIcon status={run.status} />
        <h3 className="font-semibold">{title}</h3>
        <span className="font-mono text-xs text-muted">{money(run.cost)}</span>
        {run.runId && <a className="ml-auto text-accent hover:underline" href={`/api/runs/${run.runId}/log`}>Full log (JSON)</a>}
      </header>
      <ol className="py-2">
        {events.map((e) => (
          <li key={e.id} className="grid grid-cols-[48px_minmax(0,1fr)] gap-2 px-4 py-1.5">
            <time className="font-mono text-xs leading-5 text-muted">{clock(Date.parse(e.at) - Date.parse(run.startedAt))}</time>
            <Item e={e} />
          </li>
        ))}
        {!events.length && <Empty>Waiting for the first step…</Empty>}
      </ol>
    </section>
  )
}

const More = ({ title, children }: { title: ReactNode; children: string }) => (
  <details>
    <summary>{title}</summary>
    <pre className="mt-1 max-h-80 overflow-auto rounded bg-inset p-2 font-mono text-xs leading-5 whitespace-pre-wrap break-words">{children}</pre>
  </details>
)

function Item({ e }: { e: ScanEvent }) {
  const d = e.data
  switch (e.type) {
    case 'started':
      return <p className="font-medium">{d.task}</p>
    case 'thought':
      return <p className="whitespace-pre-wrap text-muted">{d.text}</p>
    case 'message':
      return <p className="whitespace-pre-wrap">{d.text}</p>
    case 'tool_call': {
      const input = JSON.stringify(d.input)
      const call = <code className="font-mono text-xs break-all text-accent">{d.tool}({input.length > 100 ? input.slice(0, 100) + '…' : input})</code>
      return input.length > 100 ? <More title={call}>{JSON.stringify(d.input, null, 2)}</More> : <p>{call}</p>
    }
    case 'tool_result':
      return <More title={<span className={d.isError ? 'text-failed-fg' : 'text-muted'}>{d.isError ? 'Error from' : 'Result of'} {d.tool}, {plural(d.output.split('\n').length, 'line')}</span>}>{d.output}</More>
    case 'new_finding':
      return <p className="space-x-2"><Severity value={d.severity} /><b className="font-semibold">New: {d.title}</b> <code className="font-mono text-xs text-fg-2">{d.file}:{d.line}</code></p>
    case 'verdicts':
      return <p><b className="font-semibold">Verdicts:</b> {d.confirmed} confirmed, {d.false_positive} false positive, {d.unsure} unsure, {d.newFindings} new</p>
    case 'rejected':
      return <p className="text-muted"><b className="font-semibold">Claim rejected:</b> {d.title} ({d.file}:{d.line}). {d.why}.</p>
    case 'validated':
      return <p><b className="font-semibold">{{ confirmed: 'Confirmed', false_positive: 'Refuted', unsure: 'Unsure' }[d.verdict as string]}:</b> {d.title}. <span className="text-fg-2">{d.reason}</span></p>
    case 'compacted':
      return <p><b className="font-semibold">History shortened:</b> {plural(d.tasks, 'older task')} turned into notes, {(d.before / 1000).toFixed(1)}K → {(d.after / 1000).toFixed(1)}K tokens</p>
    case 'merged':
      return <p><b className="font-semibold">Merged {plural(d.count, 'duplicate')} into:</b> {d.title}. <span className="text-fg-2">{d.reason}</span></p>
    case 'context_cleared':
      return <p className="text-muted">Context cleaned: {plural(d.results, 'old tool result')} dropped, {Math.round(d.tokens / 1000)}K tokens.</p>
    case 'fallback':
      return <p>{d.from} declined, {d.to} continues.</p>
    case 'failed':
      return <p className="border-l-2 border-failed-fg pl-2 text-failed-fg">Failed: {d.message}</p>
    default: // a new event type from the backend still shows up
      return <More title={<span className="font-medium">{e.type}</span>}>{JSON.stringify(d, null, 2)}</More>
  }
}
