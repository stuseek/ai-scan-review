import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { carryOver } from '../rescan.js'
import { readPackages, scanDependencies } from './deps.js'

let dir: string
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'deps-'))
  await writeFile(join(dir, 'package.json'), JSON.stringify({ dependencies: { a: '1.0.0', b: 'latest' } }))
})
afterEach(() => vi.unstubAllGlobals())

const vuln = (id: string, severity: string) => ({ id, summary: id, database_specific: { severity }, affected: [] })
function mockOsv(vulns: any[], status = 200) {
  vi.stubGlobal('fetch', async (url: string) =>
    url.endsWith('/querybatch')
      ? Response.json({ results: [{ vulns: vulns.map((v) => ({ id: v.id })) }] })
      : Response.json(vulns.find((v) => url.endsWith(v.id)), { status }))
}

it('fails when OSV.dev does not answer, a missing answer is not "no vulnerabilities"', async () => {
  mockOsv([vuln('GHSA-1', 'HIGH')], 403)
  await expect(scanDependencies(dir)).rejects.toThrow('OSV.dev answered 403')
})

it('knows when the installed version is not clear', async () => {
  expect(await readPackages(dir)).toMatchObject({ packages: [{ name: 'a', version: '1.0.0' }], unclear: ['b'] })
})

it('a rescan reviews a package again when it has a new advisory, but keeps the mark of the user', async () => {
  mockOsv([vuln('GHSA-1', 'LOW')])
  const [old] = await scanDependencies(dir)
  mockOsv([vuln('GHSA-1', 'LOW'), vuln('GHSA-2', 'CRITICAL')])
  const now = await scanDependencies(dir)

  const byAgent = await carryOver([{ ...old, verdict: 'false_positive', reviewedBy: 'dependencies' }], now, dir, [])
  expect(byAgent.findings[0]).toMatchObject({ severity: 'critical', known: true })
  expect(byAgent.findings[0].verdict).toBeUndefined()
  const byUser = await carryOver([{ ...old, verdict: 'false_positive', reviewedBy: 'user' }], now, dir, [])
  expect(byUser.findings[0].verdict).toBe('false_positive')
})
