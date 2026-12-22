import { useState } from 'react'
import { findingAction, type Finding, type Meta, type Scan } from '../api'
import { runName, type AgentRun } from '../runs'
import { ErrorText, StatusIcon, repoName } from '../ui'
import { Feed } from './Feed'

const CHECK = { fixed: 'Fixed', present: 'Still present', unsure: 'Not sure' }
const WORKING = { revalidate: 'Checking the newest code…', fix: 'Writing and checking a fix…', pr: 'Opening the pull request…' }

type Props = { scan: Scan; f: Finding; meta: Meta; runs: AgentRun[]; onChange: () => void }

export function FindingActions({ scan, f, meta, runs, onChange }: Props) {
  const [busy, setBusy] = useState<keyof typeof WORKING | null>(null)
  const [error, setError] = useState('')
  const { patch, recheck } = f
  const transitive = f.package && !f.package.direct
  const canCheck = meta.agentsEnabled || f.package

  async function run(action: keyof typeof WORKING) {
    if (action === 'pr' && !confirm(`Open a pull request in ${repoName(scan.repoUrl)}?`)) return
    setBusy(action)
    setError('')
    try {
      await findingAction(scan.id, f.id, action)
      onChange()
    } catch (err) {
      setError((err as Error).message)
    }
    setBusy(null)
  }

  return (
    <div className="max-w-[100ch] space-y-3 border-t border-line pt-3 pb-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn disabled:opacity-50" disabled={!!busy || !canCheck} onClick={() => run('revalidate')}>Revalidate</button>
        <button className="btn disabled:opacity-50" disabled={!!busy || !meta.agentsEnabled || transitive || !!patch?.prUrl} onClick={() => run('fix')}>{patch ? 'Create a new fix' : 'Create fix'}</button>
        {busy && <span className="flex items-center gap-2 text-fg-2"><StatusIcon status="running" />{WORKING[busy]}</span>}
        {!busy && !meta.agentsEnabled && <span className="text-muted">Needs an ANTHROPIC_API_KEY.</span>}
        {!busy && transitive && <span className="text-muted">No automatic fix: this package comes in through another one.</span>}
      </div>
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
