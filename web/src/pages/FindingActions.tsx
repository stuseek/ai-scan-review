import { useEffect, useRef, useState } from 'react'
import { findingAction, type Finding, type Meta, type Scan } from '../api'
import { runName, type AgentRun } from '../runs'
import { ErrorText, StatusIcon, repoName } from '../ui'
import { Feed } from './Feed'

const CHECK = { fixed: 'Fixed', present: 'Still present', unsure: 'Not sure' }
const WORKING = { revalidate: 'Checking the newest code…', fix: 'Writing and checking a fix…', pr: 'Opening the pull request…', mark: 'Saving…' }

type Props = { scan: Scan; f: Finding; meta: Meta; runs: AgentRun[]; onChange: () => void; start?: RowAction }

export type RowAction = 'fix' | 'mark' | 'unmark' // a button in the table row, it opens the finding and starts here

export const canFix = (f: Finding, meta: Meta) => meta.agentsEnabled && !(f.package && !f.package.direct) && !f.patch?.prUrl

export function FindingActions({ scan, f, meta, runs, onChange, start }: Props) {
  const [busy, setBusy] = useState<keyof typeof WORKING | null>(null)
  const [error, setError] = useState('')
  const { patch, recheck } = f
  const transitive = f.package && !f.package.direct
  const canCheck = meta.agentsEnabled || f.package

  const wrong = f.verdict === 'false_positive'
  const [marking, setMarking] = useState(start === 'mark')
  const [reason, setReason] = useState('')

  async function run(action: keyof typeof WORKING, body = {}) {
    if (action === 'pr' && !confirm(`Open a pull request in ${repoName(scan.repoUrl)}?`)) return
    setBusy(action)
    setError('')
    try {
      await findingAction(scan.id, f.id, action, body)
      onChange()
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(null)
  }

  const started = useRef(false)
  useEffect(() => {
    if (started.current) return
    started.current = true
    if (start === 'fix') run('fix')
    if (start === 'unmark') run('mark', { verdict: 'confirmed' })
  }, [])

  return (
    <div className="max-w-[100ch] space-y-3 border-t border-line pt-3 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn disabled:opacity-50" disabled={!!busy || !canCheck} onClick={() => run('revalidate')}>Revalidate</button>
        <button className="btn disabled:opacity-50" disabled={!!busy || !canFix(f, meta)} onClick={() => run('fix')}>{patch ? 'Create a new fix' : 'Create fix'}</button>
        {wrong
          ? <button className="btn disabled:opacity-50" disabled={!!busy} onClick={() => run('mark', { verdict: 'confirmed' })}>Not a false positive</button>
          : <button className="btn disabled:opacity-50" disabled={!!busy} aria-expanded={marking} onClick={() => setMarking(!marking)}>Mark as false positive</button>}
        {busy && <span className="flex items-center gap-2 text-fg-2"><StatusIcon status="running" />{WORKING[busy]}</span>}
        {!busy && !meta.agentsEnabled && <span className="text-muted">Needs an ANTHROPIC_API_KEY.</span>}
        {!busy && transitive && <span className="text-muted">No automatic fix: this package comes in through another one.</span>}
      </div>
      {marking && !wrong && (
        <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setMarking(false); run('mark', { verdict: 'false_positive', reason }) }}>
          <label className="flex min-w-60 flex-1 flex-col gap-1">
            <span>Why is it not a problem? The agents will see this in the next scan.</span>
            <input autoFocus maxLength={500} className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Optional" />
          </label>
          <button className="btn btn-primary h-8">Mark</button>
        </form>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      {recheck && <p><b className="font-semibold">{CHECK[recheck.verdict]} in the newest code</b> ({new Date(recheck.at).toLocaleString()}): {recheck.reason}</p>}
      {patch && (
        <div className="space-y-3">
          <p><b className="font-semibold">Proposed fix:</b> {patch.summary}</p>
          <Diff text={patch.diff} />
          <p><b className="font-semibold">Check after the fix: {CHECK[patch.check.verdict].toLowerCase()}.</b> {patch.check.reason}</p>
          {patch.check.breaksCode && <ErrorText>This fix may break the code. Read the check above before you use it.</ErrorText>}
          <p className="text-muted">The project's tests were not run.{f.package && ' Run npm install to update the lock file.'}{f.category === 'secret' && ' The old value stays in the git history, so rotate it.'}</p>
          {patch.prUrl ? (
            <a className="btn" href={patch.prUrl} target="_blank" rel="noreferrer">View pull request</a>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <button className="btn btn-primary disabled:opacity-50" disabled={!!busy || !meta.canOpenPr} onClick={() => run('pr')}>Open pull request</button>
              {!meta.canOpenPr && <span className="text-muted">Add a GITHUB_TOKEN with write access to .env.</span>}
            </div>
          )}
        </div>
      )}
      {runs.map((r) => (
        <details key={r.label} open={r.status === 'running'}>
          <summary className="text-fg-2">{runName(meta.agents, r)} agent steps</summary>
          <div className="mt-2"><Feed run={r} name={runName(meta.agents, r)} /></div>
        </details>
      ))}
    </div>
  )
}

const Diff = ({ text }: { text: string }) => (
  <pre className="panel overflow-x-auto py-2 font-mono text-xs leading-5">
    {text.split('\n').filter((l) => !/^(=====|\\ No newline)/.test(l)).map((l, i) => (
      <div key={i} className={`min-w-fit px-3 ${/^(---|\+\+\+|@@)/.test(l) ? 'text-muted' : l[0] === '+' ? 'bg-done-bg text-done-fg' : l[0] === '-' ? 'bg-failed-bg text-failed-fg' : ''}`}>{l || ' '}</div>
    ))}
  </pre>
)
