import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { fetchRetry } from '../http.js'
import { SEVERITIES, type Finding, type Severity } from '../types.js'
import { fingerprint } from './files.js'

type Pkg = { name: string; version: string; dev: boolean; direct: boolean }

const OSV = 'https://api.osv.dev/v1'

async function readJson(dir: string, name: string) {
  const text = await readFile(join(dir, name), 'utf8').catch(() => null)
  if (text === null) return null
  try {
    return JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error(`${name} is not valid JSON`)
  }
}

// Exact versions from package-lock.json (v1, v2, v3), or pinned versions from package.json.
export async function readPackages(dir: string) {
  const pkgJson = await readJson(dir, 'package.json')
  const lock = await readJson(dir, 'package-lock.json')
  const direct = new Set(Object.keys({ ...pkgJson?.dependencies, ...pkgJson?.devDependencies }))
  const packages: Pkg[] = []

  if (lock?.packages) {
    for (const [path, p] of Object.entries<any>(lock.packages)) {
      if (!path.includes('node_modules/')) continue
      const name = path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length)
      packages.push({ name, version: p.version, dev: !!p.dev, direct: direct.has(name) && path === 'node_modules/' + name })
    }
  } else if (lock?.dependencies) {
    const walk = (deps: Record<string, any>, top: boolean) => {
      for (const [name, p] of Object.entries(deps)) {
        packages.push({ name, version: p.version, dev: !!p.dev, direct: top && direct.has(name) })
        if (p.dependencies) walk(p.dependencies, false)
      }
    }
    walk(lock.dependencies, true)
  } else if (pkgJson) {
    for (const [deps, dev] of [[pkgJson.dependencies, false], [pkgJson.devDependencies, true]] as const) {
      for (const [name, range] of Object.entries<string>(deps ?? {})) {
        packages.push({ name, version: range.replace(/^[\^~=v\s]+/, '').trim(), dev, direct: true })
      }
    }
  }

  // keep real versions only (skips git urls, file: links, ranges), one entry per name@version
  const unique = new Map<string, Pkg>()
  for (const p of packages.filter((p) => /^\d+\.\d+\.\d+([-+][\w.+-]+)?$/.test(p.version ?? ''))) {
    const key = p.name + '@' + p.version
    const seen = unique.get(key)
    unique.set(key, seen ? { ...p, dev: seen.dev && p.dev, direct: seen.direct || p.direct } : p)
  }
  const found = [...unique.values()]
  const unclear = [...direct].filter((name) => !found.some((p) => p.name === name)) // for example "latest" without a lock file
  return { file: lock ? 'package-lock.json' : 'package.json', packages: found, unclear }
}

function compareVersions(a: string, b: string) {
  const pa = a.split(/[.-]/).map(Number)
  const pb = b.split(/[.-]/).map(Number)
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return (pa[i] || 0) - (pb[i] || 0)
  return 0
}

function toSeverity(osvSeverity?: string): Severity {
  const s = osvSeverity?.toLowerCase()
  if (s === 'critical' || s === 'high' || s === 'low') return s
  return 'medium' // MODERATE, MEDIUM or unknown
}

// The lowest fixed version above the installed one.
function fixedVersion(vuln: any, pkg: Pkg) {
  const affected = vuln.affected?.find((a: any) => a.package?.name === pkg.name)
  const fixed: string[] = (affected?.ranges ?? []).flatMap((r: any) => r.events).map((e: any) => e.fixed).filter(Boolean)
  return fixed.filter((v) => compareVersions(v, pkg.version) > 0).sort(compareVersions)[0]
}

async function osvBatch(packages: Pkg[]) {
  const ids: string[][] = []
  for (let i = 0; i < packages.length; i += 500) {
    const queries = packages.slice(i, i + 500).map((p) => ({ package: { name: p.name, ecosystem: 'npm' }, version: p.version }))
    const res = await fetchRetry(`${OSV}/querybatch`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ queries }),
    })
    if (!res.ok) throw new Error(`OSV.dev answered ${res.status}`)
    const data = (await res.json()) as { results: { vulns?: { id: string }[] }[] }
    ids.push(...data.results.map((r) => (r.vulns ?? []).map((v) => v.id)))
  }
  return ids
}

async function osvDetails(ids: string[]) {
  const details = new Map<string, any>()
  for (let i = 0; i < ids.length; i += 20) {
    await Promise.all(
      ids.slice(i, i + 20).map(async (id) => {
        const res = await fetchRetry(`${OSV}/vulns/${id}`)
        // without the details we would report the package as safe
        if (!res.ok) throw new Error(`OSV.dev answered ${res.status}`)
        details.set(id, await res.json())
      }),
    )
  }
  return details
}

export async function scanDependencies(dir: string) {
  const { file, packages } = await readPackages(dir)
  if (!packages.length) return []

  const idsPerPackage = await osvBatch(packages)
  const details = await osvDetails([...new Set(idsPerPackage.flat())])

  const findings: Finding[] = []
  packages.forEach((pkg, i) => {
    const vulns = idsPerPackage[i].map((id) => details.get(id))
    if (!vulns.length) return

    const severities = vulns.map((v) => toSeverity(v.database_specific?.severity))
    const fixes = vulns.map((v) => fixedVersion(v, pkg)).filter(Boolean).sort(compareVersions)
    const upgradeTo = fixes.at(-1) // the highest one covers the others
    const unfixed = vulns.length - fixes.length
    const lines = vulns.map((v) => {
      const cve = v.aliases?.find((a: string) => a.startsWith('CVE-'))
      return `${v.id}${cve ? ` (${cve})` : ''}: ${v.summary ?? 'no summary'}`
    })

    findings.push({
      id: fingerprint('dependency', pkg.name, pkg.version),
      category: 'dependency',
      rule: 'known-vulnerability',
      title: `${pkg.name}@${pkg.version} has ${vulns.length} known ${vulns.length === 1 ? 'vulnerability' : 'vulnerabilities'}`,
      severity: SEVERITIES.find((s) => severities.includes(s))!,
      file,
      details: lines.join('\n'),
      fix: upgradeTo
        ? `Upgrade ${pkg.name} to ${upgradeTo} or later.${pkg.direct ? '' : ' It comes in through another package: upgrade that one, or set the version with "overrides" in package.json.'}${unfixed ? ` ${unfixed} of the ${vulns.length} have no fixed version yet.` : ''}`
        : `No fixed version is published. Replace or remove ${pkg.name}.`,
      package: { ...pkg, fixedIn: upgradeTo },
    })
  })
  return findings
}
