import { mkdtemp, readFile, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'
import { repoTools } from './agents/tools.js'
import { createScan, getScan, saveFix, updateScan } from './db.js'
import { openPullRequest } from './fix.js'
import { isBreaking } from './override.js'
import type { Finding } from './types.js'

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs() })

it('replace_lines changes only lines that match, also when the secret is masked', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'fix-test-'))
  await writeFile(join(dir, 'a.js'), "const a = 1\nconst password = 'supersecret123'\n")
  const { replace_lines } = repoTools(dir, ['a.js'])
  const change = { path: 'a.js', from_line: 2, to_line: 2, new_text: 'const password = process.env.PASSWORD' }
  await expect(replace_lines.run({ ...change, old_text: 'const b = 2' })).rejects.toThrow('does not match')
  await replace_lines.run({ ...change, old_text: "const password = 'supe****'" })
  expect(await readFile(join(dir, 'a.js'), 'utf8')).toBe('const a = 1\nconst password = process.env.PASSWORD\n')
})

const finding: Finding = {
  id: 'f1', category: 'code', rule: 'eval', title: 'eval() call', severity: 'high', file: 'a.js', line: 1, fix: 'Remove it',
  patch: { summary: 'Removed eval.', diff: '', check: { verdict: 'fixed', reason: 'No eval.' } },
}

function scanWithFix() {
  const id = createScan('https://github.com/me/app', { rounds: 1 })
  updateScan(id, { status: 'done', findings: [finding] })
  saveFix(id, 'f1', { baseCommit: 'base1', files: [{ path: 'a.js', content: 'ok' }] })
  return getScan(id)!
}

function mockGithub(push: boolean) {
  const calls: { method: string; path: string; body: any }[] = []
  vi.stubEnv('GITHUB_TOKEN', 'test')
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    calls.push({ method: init.method!, path: url.replace('https://api.github.com/repos/me/app', ''), body: init.body && JSON.parse(init.body as string) })
    return Response.json({ default_branch: 'main', permissions: { push }, sha: 'new1', html_url: 'https://github.com/me/app/pull/1' })
  })
  return calls
}

it('opens a pull request from the commit the fix was made on', async () => {
  const calls = mockGithub(true)
  const scan = scanWithFix()
  await openPullRequest(scan, scan.findings[0])
  expect(calls.map((c) => c.path)).toEqual(['', '/git/trees', '/git/commits', '/git/refs', '/pulls'])
  expect(calls[2].body.parents).toEqual(['base1'])
  expect(calls[4].body).toMatchObject({ base: 'main', title: 'Fix: eval() call' })
  expect(getScan(scan.id)!.findings[0].patch!.prUrl).toBe('https://github.com/me/app/pull/1')
})

it('writes nothing when the token has no write access', async () => {
  const calls = mockGithub(false)
  const scan = scanWithFix()
  await expect(openPullRequest(scan, scan.findings[0])).rejects.toThrow('cannot write')
  expect(calls.every((c) => c.method === 'GET')).toBe(true)
})

it('does not open a pull request with a fix that failed its check', async () => {
  const calls = mockGithub(true)
  const scan = scanWithFix()
  const patch = { ...finding.patch!, check: { verdict: 'fixed' as const, reason: 'No import.', breaksCode: true } }
  await expect(openPullRequest(scan, { ...finding, patch })).rejects.toThrow('did not pass its check')
  expect(calls).toEqual([])
})

it('knows which version steps can break the code', () => {
  expect(isBreaking('1.2.3', '1.9.0')).toBe(false)
  expect(isBreaking('0.4.23', '1.1.4')).toBe(true)
  expect(isBreaking('0.5.3', '0.6.1')).toBe(true)
})
