import { useState, type ReactNode } from 'react'
import { Link } from './router'

const SEVERITY: Record<string, { bars: number; color: string }> = {
  critical: { bars: 4, color: 'bg-critical-bg text-critical-fg' },
  high: { bars: 3, color: 'bg-high-bg text-high-fg' },
  medium: { bars: 2, color: 'bg-medium-bg text-medium-fg' },
  low: { bars: 1, color: 'bg-low-bg text-low-fg' },
  none: { bars: 0, color: 'bg-queued-bg text-queued-fg' },
}

export function Severity({ value }: { value: string }) {
  const { bars, color } = SEVERITY[value]
  return (
    <span className={`severity inline-flex h-5 items-center gap-1.5 rounded-[2px] px-1.5 text-xs font-medium capitalize ${color}`}>
      <svg width="13" height="10" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <rect key={n} x={(n - 1) * 3.5} y={10 - n * 2.5} width="2" height={n * 2.5} fill="currentColor" opacity={n <= bars ? 1 : 0.3} />
        ))}
      </svg>
      {value}
    </span>
  )
}

export function StatusIcon({ status }: { status: string }) {
  if (status === 'done') return <svg width="12" height="12" className="text-done-fg" aria-hidden><path d="M2 6.5 5 9.5 10.5 3" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
  if (status === 'failed') return <svg width="12" height="12" className="text-failed-fg" aria-hidden><path d="M2.5 2.5 9.5 9.5 M9.5 2.5 2.5 9.5" stroke="currentColor" strokeWidth="1.5" /></svg>
  if (status === 'queued') return <svg width="12" height="12" className="text-muted" aria-hidden><circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
  return <svg width="12" height="12" className="animate-spin text-running-fg" aria-hidden><path d="M6 1.5 A4.5 4.5 0 1 1 1.5 6" fill="none" stroke="currentColor" strokeWidth="1.5" /></svg>
}

const STATUS: Record<string, string> = {
  queued: 'bg-queued-bg text-queued-fg',
  done: 'bg-done-bg text-done-fg',
  failed: 'bg-failed-bg text-failed-fg',
}

export const Status = ({ value }: { value: string }) => (
  <span className={`inline-flex h-5.5 items-center gap-1.5 rounded-full px-2 text-xs font-medium capitalize ${STATUS[value] ?? 'bg-running-bg text-running-fg'}`}>
    <StatusIcon status={value} />
    {value}
  </span>
)

export const Section = ({ title, children }: { title: string; children: ReactNode }) => (
  <section>
    <h2 className="mb-3 text-[17px] leading-6 font-semibold">{title}</h2>
    {children}
  </section>
)

export const Empty = ({ children }: { children: ReactNode }) => (
  <div className="flex min-h-24 flex-col items-center justify-center gap-2 p-4 text-center text-muted">{children}</div>
)

export const ErrorText = ({ children }: { children: ReactNode }) => (
  <p role="alert" className="border-l-2 border-failed-fg bg-failed-bg px-3 py-2 text-failed-fg">{children}</p>
)

export const DemoTag = () => <span title="A real scan, recorded earlier. It comes with the app." className="rounded-[2px] bg-queued-bg px-1.5 py-0.5 text-xs text-queued-fg">Recorded example</span>

export const Crumbs = ({ items }: { items: { name: string; to?: string }[] }) => (
  <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap gap-2 text-[13px] text-muted">
    {items.map((c, i) => (
      <span key={i} className="flex min-w-0 gap-2 wrap-anywhere">
        {i > 0 && <span aria-hidden>/</span>}
        {c.to ? <Link to={c.to} className="hover:text-fg hover:underline">{c.name}</Link> : c.name}
      </span>
    ))}
  </nav>
)

// 1 … 4 5 6 … 12
function pageNumbers(current: number, pages: number) {
  const near = Array.from({ length: pages }, (_, i) => i).filter((i) => i === 0 || i === pages - 1 || Math.abs(i - current) <= 1)
  return near.flatMap((n, i) => (i > 0 && n - near[i - 1] > 1 ? [null, n] : [n]))
}

// Splits a list into pages. "start" is the index of the item that must be visible first.
export function usePages<T>(items: T[], defaultSize: number, start = 0) {
  const [size, setSize] = useState(defaultSize)
  const [page, setPage] = useState(Math.floor(Math.max(0, start) / size))
  const pages = Math.max(1, Math.ceil(items.length / size))
  const current = Math.min(page, pages - 1)
  const from = current * size
  const pager = items.length > defaultSize && (
    <nav aria-label="Pages" className="pager flex flex-wrap items-center justify-between gap-2 px-4 py-2 text-[13px] text-fg-2">
      <span className="flex items-center gap-3">
        {from + 1}–{Math.min(from + size, items.length)} of {items.length}
        <select aria-label="Rows per page" className="field" value={size} onChange={(e) => { setSize(Number(e.target.value)); setPage(0) }}>
          {[1, 2, 4].map((n) => <option key={n} value={defaultSize * n}>{defaultSize * n} per page</option>)}
        </select>
      </span>
      <span className="flex flex-wrap items-center gap-1">
        <button className="btn disabled:opacity-40" disabled={current === 0} onClick={() => setPage(current - 1)}>Previous</button>
        {pageNumbers(current, pages).map((n, i) =>
          n === null
            ? <span key={i} className="px-1">…</span>
            : <button key={i} className={'btn ' + (n === current ? 'btn-primary' : '')} aria-label={'Page ' + (n + 1)} aria-current={n === current ? 'page' : undefined} onClick={() => setPage(n)}>{n + 1}</button>,
        )}
        <button className="btn disabled:opacity-40" disabled={current === pages - 1} onClick={() => setPage(current + 1)}>Next</button>
      </span>
    </nav>
  )
  return { shown: items.slice(from, from + size), pager, setPage }
}

export const isRunning = (status: string) => status !== 'done' && status !== 'failed'
export const repoName = (url: string) => url.replace(/^https:\/\/github\.com\//, '').replace(/(\.git)?\/?$/, '')
export const projectUrl = (repoUrl: string) => '/projects/' + repoName(repoUrl)
export const money = (usd: number) => '$' + usd.toFixed(usd < 0.1 ? 3 : 2)
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

export function clock(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}
