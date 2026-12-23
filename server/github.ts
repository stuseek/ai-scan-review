import { extract } from 'tar'
import { fetchRetry } from './http.js'

export const GITHUB_URL = /^https:\/\/github\.com\/([\w-]+)\/(?!\.\.?(?:\.git)?\/?$)([\w.-]+?)(?:\.git)?\/?$/

export const MAX_FILE = 1024 * 1024 // skip files over 1 MB, except the lock file, which is often bigger
const MAX_LOCK = 20 * 1024 * 1024
export const MAX_TOTAL = 200 * 1024 * 1024 // refuse repos over 200 MB unpacked
const SKIP = /(^|\/)(node_modules|\.git|dist|build|coverage)\/|\.(png|jpe?g|gif|ico|svg|woff2?|ttf|eot|zip|gz|tgz|jar|mp4|mp3|pdf|exe|dll|so|dylib|wasm|min\.js)$/i

// One GitHub API call. The token is optional for reading and required for opening a PR.
export async function github(path: string, body?: unknown) {
  const headers: Record<string, string> = { 'user-agent': 'ai-scan-review' }
  if (process.env.GITHUB_TOKEN) headers.authorization = `Bearer ${process.env.GITHUB_TOKEN}`
  const res = await (body ? fetch : fetchRetry)('https://api.github.com' + path, {
    method: body ? 'POST' : 'GET',
    body: body ? JSON.stringify(body) : undefined,
    headers,
    signal: AbortSignal.timeout(120_000),
  })
  if (res.status === 404) throw new Error('Repository not found or not public')
  if (res.status === 429 || res.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub limits our requests now. Try again later, or set GITHUB_TOKEN')
  if (!res.ok) throw new Error(`GitHub answered ${res.status}: ${((await res.json().catch(() => ({}))) as { message?: string }).message ?? ''}`)
  return res
}

export function repoPath(repoUrl: string) {
  const [, owner, repo] = repoUrl.match(GITHUB_URL)!
  return `/repos/${owner}/${repo}`
}

// Downloads one commit (or the default branch) as a tarball and unpacks it into dir.
// No git clone: nothing from the repo is executed, links are not unpacked.
export async function downloadRepo(repoUrl: string, dir: string, commit = '') {
  const res = await github(`${repoPath(repoUrl)}/tarball/${commit}`)

  let total = 0
  let files = 0
  await extract({
    input: res.body!,
    cwd: dir,
    strip: 1,
    filter: (path, entry) => {
      if (entry.type !== 'File' && entry.type !== 'Directory') return false
      if (SKIP.test(path) || (entry.size ?? 0) > (path.endsWith('/package-lock.json') ? MAX_LOCK : MAX_FILE)) return false
      total += entry.size ?? 0
      if (total > MAX_TOTAL) throw new Error('Repository is too big for this demo (over 200 MB)')
      if (entry.type === 'File') files++
      return true
    },
  })
  return { files }
}
