import { useEffect, useState } from 'react'
import { api, type ScanEvent } from './api'

// GET once (and again when `key` changes).
export function useApi<T>(path: string, key: unknown = null) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    let old = false // a slow answer must not replace a newer one
    api<T>(path).then(
      (d) => { if (!old) { setData(d); setError(null) } },
      (e) => { if (!old) setError(e.message) },
    )
    return () => { old = true }
  }, [path, key])
  return { data, error }
}

// All events of a scan: the saved history first, then live ones (server-sent events).
export function useEvents(scanId: string) {
  const [events, setEvents] = useState<ScanEvent[]>([])
  useEffect(() => {
    setEvents([])
    const source = new EventSource(`/api/scans/${scanId}/events`)
    source.onmessage = (m) => {
      const event: ScanEvent = JSON.parse(m.data)
      setEvents((list) => (list.some((e) => e.id === event.id) ? list : [...list, event]))
    }
    return () => source.close()
  }, [scanId])
  return events
}

// The current time, updated every second while `active`.
export function useNow(active: boolean) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    if (!active) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [active])
  return now
}
