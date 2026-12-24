// fetch with two more attempts when the network fails, or the server is busy (429) or has a problem (5xx).
// Do not use it for requests that create something.
export async function fetchRetry(url: string, init?: RequestInit) {
  for (let attempt = 1; ; attempt++) {
    const last = attempt === 3
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000), ...init })
      if ((res.status < 500 && res.status !== 429) || last) return res
    } catch {
      if (last) throw new Error(`No answer from ${new URL(url).host}. Check the network and try again`)
    }
    await new Promise((done) => setTimeout(done, attempt * 1000))
  }
}
