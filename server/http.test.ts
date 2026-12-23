import { afterEach, expect, it, vi } from 'vitest'
import { fetchRetry } from './http.js'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

it('tries again when the network fails, and gives up after three times', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout'] })
  const answers = [new Error('fetch failed'), new Response('', { status: 503 }), new Response('ok')]
  const fetch = vi.fn(async () => { const a = answers.shift() ?? new Error('fetch failed'); if (a instanceof Error) throw a; return a })
  vi.stubGlobal('fetch', fetch)
  const first = fetchRetry('https://api.osv.dev/v1')
  await vi.runAllTimersAsync()
  expect((await first).status).toBe(200)

  const second = expect(fetchRetry('https://api.osv.dev/v1')).rejects.toThrow('No answer from api.osv.dev')
  await vi.runAllTimersAsync()
  await second
  expect(fetch).toHaveBeenCalledTimes(6)
})
