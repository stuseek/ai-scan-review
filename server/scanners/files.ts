import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import type { Category, Finding, Rule } from '../types.js'

export async function listFiles(dir: string) {
  const entries = await readdir(dir, { recursive: true, withFileTypes: true })
  return entries
    .filter((e) => e.isFile())
    .map((e) => relative(dir, join(e.parentPath, e.name)))
    .sort()
}

export function fingerprint(...parts: (string | number | undefined)[]) {
  return createHash('sha1').update(parts.join(':')).digest('hex').slice(0, 12)
}

// Runs line-based regex rules over the given files.
export async function matchRules(dir: string, files: string[], rules: Rule[], category: Category) {
  const findings: Finding[] = []
  const seen = new Map<string, number>()
  for (const file of files) {
    const lines = (await readFile(join(dir, file), 'utf8')).split('\n')
    lines.forEach((text, i) => {
      if (text.length > 500) return // minified or generated code
      for (const rule of rules) {
        if (!rule.pattern.test(text)) continue
        // the id uses the text of the line, not its number, so a finding keeps its id when code above it changes
        const key = [category, rule.id, file, text.trim()].join(':')
        const copy = (seen.get(key) ?? 0) + 1
        seen.set(key, copy)
        findings.push({
          id: fingerprint(key, copy),
          category,
          rule: rule.id,
          title: rule.title,
          severity: rule.severity,
          file,
          line: i + 1,
          snippet: text.trim().slice(0, 200),
          fix: rule.fix,
        })
      }
    })
  }
  return findings
}
