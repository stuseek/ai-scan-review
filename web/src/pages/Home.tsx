import { useState, type FormEvent } from 'react'
import { startScan, type Meta, type ScanSummary } from '../api'
import { useApi } from '../hooks'
import { Link, navigate } from '../router'
import { Empty, ErrorText, Severity, Status, repoName } from '../ui'

export function Home() {
  const [repoUrl, setRepoUrl] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const scans = useApi<ScanSummary[]>('/scans')
  const meta = useApi<Meta>('/meta')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { id } = await startScan(repoUrl)
      navigate('/scans/' + id)
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-[1080px] space-y-10 py-4">
      <form onSubmit={submit} className="space-y-2">
        <h1 className="mb-4 text-2xl font-semibold">Scan a repository</h1>
        <label htmlFor="repo" className="block font-medium">Public GitHub repository</label>
        <div className="flex gap-2">
          <input id="repo" autoFocus required value={repoUrl} onChange={(e) => setRepoUrl(e.target.value)} placeholder="https://github.com/owner/repo"
            className="h-11 min-w-0 flex-1 rounded border border-line-strong bg-surface px-3 font-mono" />
          <button disabled={busy} className="btn btn-primary h-11 px-5 text-sm disabled:opacity-60">Start scan</button>
        </div>
        {error && <ErrorText>{error}</ErrorText>}
        <p className="text-muted">
          The code is only read, never executed. To try it, use{' '}
          <button type="button" className="text-accent underline" onClick={() => setRepoUrl('https://github.com/snyk-labs/nodejs-goof')}>snyk-labs/nodejs-goof</button>,
          a vulnerable demo app.
        </p>
        {meta.data && !meta.data.agentsEnabled && (
          <p className="border-l-2 border-medium-fg bg-medium-bg px-3 py-2 text-medium-fg">No Claude API key is set, so scans run with the rule scanners only. Add ANTHROPIC_API_KEY to .env to turn on the agents.</p>
        )}
      </form>

      <section>
        <h2 className="mb-3 text-[17px] font-semibold">Recent scans</h2>
        {scans.error && <ErrorText>{scans.error}</ErrorText>}
        <div className="panel overflow-x-auto">
          {scans.data?.length === 0 && <Empty>No scans yet. Paste a repository URL above to start one.</Empty>}
          {!!scans.data?.length && (
            <table className="w-full">
              <thead><tr><th>Repository</th><th>Status</th><th>Risk</th><th>Started</th></tr></thead>
              <tbody>
                {scans.data.map((s) => (
                  <tr key={s.id} className="hover:bg-hover">
                    <td><Link to={'/scans/' + s.id} className="font-medium text-accent hover:underline">{repoName(s.repoUrl)}</Link></td>
                    <td><Status value={s.status} /></td>
                    <td>{s.risk ? <Severity value={s.risk} /> : '—'}</td>
                    <td className="whitespace-nowrap text-muted">{new Date(s.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  )
}
