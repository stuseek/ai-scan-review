import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { maskSecrets } from './scanners/secrets.js'
import type { Finding } from './types.js'

// What we know from the previous scan goes into the new one: verdicts, the user's marks, and issues found by agents.
// Returns the findings to start with, and the old ones that are gone from the code.
export async function carryOver(previous: Finding[], current: Finding[], dir: string, files: string[]) {
  const old = new Map(previous.map((f) => [f.id, f]))
  const findings: Finding[] = current.map((f) => {
    const before = old.get(f.id)
    if (!before) return { ...f, known: false }
    // new advisories for the same version of a package: the old verdict was about something else
    if (before.details !== f.details && before.reviewedBy !== 'user') return { ...f, known: true }
    const { severity, verdict, reason, reviewedBy, note, duplicateOf } = before
    return { ...f, severity, verdict, reason, reviewedBy, note, duplicateOf, known: true }
  })

  // scanners do not find these again, so look for the same line in the new code
  for (const f of previous.filter((f) => f.foundBy && files.includes(f.file))) {
    const lines = (await readFile(join(dir, f.file), 'utf8')).split('\n').map((l) => l.trim().slice(0, 200))
    const same = lines.flatMap((l, i) => (l === f.snippet || maskSecrets(l) === f.snippet ? [i + 1] : []))
    if (!same.length) continue
    const line = same.reduce((a, b) => (Math.abs(b - f.line!) < Math.abs(a - f.line!) ? b : a)) // the nearest one
    findings.push({ ...f, line, known: true, recheck: undefined, patch: undefined })
  }

  const ids = new Set(findings.map((f) => f.id))
  // the main finding is fixed but this one is not, so it is on its own now
  for (const f of findings) if (f.duplicateOf && !ids.has(f.duplicateOf)) f.duplicateOf = undefined
  return { findings, fixed: previous.filter((f) => !ids.has(f.id) && f.verdict !== 'false_positive' && !f.duplicateOf) }
}
