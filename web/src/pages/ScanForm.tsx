import { useState, type FormEvent } from 'react'
import { startScan } from '../api'
import { navigate } from '../router'
import { ErrorText } from '../ui'

const Count = ({ label, hint, value, min, onChange }: { label: string; hint: string; value: number; min: number; onChange: (n: number) => void }) => (
  <label className="flex max-w-[300px] flex-col gap-1">
    <span className="font-medium">{label}</span>
    <input type="number" required min={min} max={10} value={value} onChange={(e) => onChange(e.target.valueAsNumber)} className="field w-20 font-mono" />
    <span className="text-xs text-muted">{hint}</span>
  </label>
)

// Starts the first scan of a repository, or a rescan when the repository is given.
export function ScanForm({ repoUrl: fixedUrl, agents }: { repoUrl?: string; agents: boolean }) {
  const [repoUrl, setRepoUrl] = useState(fixedUrl ?? '')
  const [rounds, setRounds] = useState(3)
  const [brainstormRounds, setBrainstormRounds] = useState(5)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { id } = await startScan(repoUrl, { rounds, brainstormRounds })
      navigate('/scans/' + id)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {!fixedUrl && (
        <div className="space-y-2">
          <label htmlFor="repo" className="block font-medium">Public GitHub repository</label>
          <input id="repo" autoFocus required value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/owner/repo"
            className="h-11 w-full rounded border border-line-strong bg-surface px-3 font-mono" />
          <p className="text-muted">
            The code is only read, never executed. To try it, use{' '}
            <button type="button" className="text-accent underline" onClick={() => setRepoUrl('https://github.com/snyk-labs/nodejs-goof')}>snyk-labs/nodejs-goof</button>, a vulnerable demo app.
          </p>
        </div>
      )}
      {agents ? (
        <div className="flex flex-wrap gap-x-10 gap-y-4">
          <Count label="Iterations" hint="The Lead plans each one from the results of the last." value={rounds} min={1} onChange={setRounds} />
          <Count label="Extra with Brainstormer" hint="Used only when the Lead runs out of ideas. Stops early if there are no new ones." value={brainstormRounds} min={0} onChange={setBrainstormRounds} />
        </div>
      ) : (
        <p className="border-l-2 border-medium-fg bg-medium-bg px-3 py-2 text-medium-fg">No Claude API key is set, so scans run with the rule scanners only. Add ANTHROPIC_API_KEY to .env to turn on the agents.</p>
      )}
      {error && <ErrorText>{error}</ErrorText>}
      <button disabled={busy} className="btn btn-primary h-10 px-5 text-sm disabled:opacity-60">{fixedUrl ? 'Start rescan' : 'Start scan'}</button>
    </form>
  )
}
