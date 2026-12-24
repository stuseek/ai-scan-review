import { useState, type FormEvent } from 'react'
import { sendKey } from '../api'
import { Link } from '../router'
import { ErrorText } from '../ui'

// Shown when the server has no key: turn the agents on, or look at the recorded scan.
export function KeyForm({ demoId, onDone }: { demoId?: string; onDone: () => void }) {
  const [key, setKey] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      await sendKey(key)
      onDone()
    } catch (err) {
      setError((err as Error).message)
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="panel mb-8 space-y-3 p-4">
      <label htmlFor="key" className="block font-medium">Your Anthropic API key turns the agents on</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="key" type="password" autoComplete="off" required value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…"
          className="h-10 min-w-60 flex-1 rounded border border-line-strong bg-surface px-3 font-mono" />
        <button disabled={busy} className="btn btn-primary h-10 px-5 text-sm disabled:opacity-60">Use key</button>
        {demoId && <><span className="px-1 text-muted">or</span><Link to={'/scans/' + demoId} className="btn h-10 px-5 text-sm">Open the recorded scan</Link></>}
      </div>
      <p className="text-muted">Kept in memory until the server stops.</p>
      {error && <ErrorText>{error}</ErrorText>}
    </form>
  )
}
