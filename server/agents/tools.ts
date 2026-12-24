import { readFile, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { z } from 'zod'
import { maskSecrets } from '../scanners/secrets.js'
import type { Tool } from './loop.js'

const lineNumber = z.number().refine((n) => Number.isInteger(n) && n > 0, 'Line numbers are whole and start at 1')
export const MAX_LINES = 250
const CODE_FILE = /\.(js|jsx|ts|tsx|mjs|cjs)$/
const LOCK_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/
const ROUTE = /\b(app|router|server|api)\.(get|post|put|patch|delete|all)\(\s*['"`]([^'"`]+)['"`]/i
const MOUNT = /\.use\(\s*['"`]([^'"`]+)['"`]\s*,\s*([\w.]+)/

// The agents' tools. They work on the downloaded copy of the repo: paths can't leave it,
// nothing is executed, and secret values are masked before the model sees them.
// Only the Fixer gets replace_lines, the one tool that writes.
export function repoTools(dir: string, files: string[]) {
  const root = resolve(dir)
  const read = (path: string) => {
    const full = resolve(root, path)
    if (!full.startsWith(root + sep)) throw new Error('Path is outside the repository')
    return readFile(full, 'utf8')
  }
  const searchable = files.filter((f) => !LOCK_FILE.test(f))

  const grepFiles = async (list: string[], re: RegExp, limit = 100) => {
    const hits: string[] = []
    for (const file of list) {
      const lines = (await read(file)).split('\n')
      lines.forEach((line, i) => {
        if (hits.length < limit && line.length < 500 && re.test(line)) hits.push(`${file}:${i + 1}: ${line.trim()}`)
      })
    }
    return hits.length ? maskSecrets(hits.join('\n')) : 'No matches'
  }

  const list_files: Tool = {
    name: 'list_files',
    description: 'List repository files, optionally only inside one folder.',
    schema: z.strictObject({ folder: z.string().describe('Folder path, or "" for the whole repository') }),
    run: ({ folder }) => {
      const list = files.filter((f) => f.startsWith(folder))
      return list.slice(0, 400).join('\n') + (list.length > 400 ? `\n... and ${list.length - 400} more` : '')
    },
  }

  const read_file: Tool = {
    name: 'read_file',
    description: `Read lines of a file, with line numbers. At most ${MAX_LINES} lines per call.`,
    schema: z.strictObject({
      path: z.string(),
      from_line: lineNumber.describe('First line, starting at 1'),
      to_line: lineNumber.describe('Last line'),
    }),
    run: async ({ path, from_line, to_line }) => {
      const lines = (await read(path)).split('\n')
      const to = Math.min(lines.length, to_line, from_line + MAX_LINES - 1)
      const body = lines.slice(from_line - 1, to).map((line, i) => `${from_line + i}: ${line}`).join('\n')
      return `<file path="${path}" lines="${from_line}-${to}" total="${lines.length}">\n${maskSecrets(body)}\n</file>`
    },
  }

  const grep: Tool = {
    name: 'grep',
    description: 'Search all text files (except lock files) with a JavaScript regular expression. Returns file:line: text, at most 100 hits.',
    schema: z.strictObject({
      pattern: z.string().describe('JavaScript regular expression'),
      folder: z.string().describe('Folder to search in, or "" for the whole repository'),
    }),
    run: ({ pattern, folder }) => grepFiles(searchable.filter((f) => f.startsWith(folder)), new RegExp(pattern)),
  }

  const list_routes: Tool = {
    name: 'list_routes',
    description: 'List HTTP routes found in the code (Express-style app.get/router.post/...), and where routers are mounted.',
    schema: z.strictObject({}),
    run: async () => {
      const routes: string[] = []
      for (const file of files.filter((f) => CODE_FILE.test(f))) {
        ;(await read(file)).split('\n').forEach((line, i) => {
          const route = line.match(ROUTE)
          const mount = line.match(MOUNT)
          if (route) routes.push(`${route[2].toUpperCase()} ${route[3]}  (${file}:${i + 1})`)
          if (mount) routes.push(`MOUNT ${mount[1]} -> ${mount[2]}  (${file}:${i + 1})`)
        })
      }
      return routes.join('\n') || 'No routes found'
    },
  }

  const find_usages: Tool = {
    name: 'find_usages',
    description: 'Find where an npm package is imported or required in the code.',
    schema: z.strictObject({ package: z.string() }),
    run: ({ package: name }) => {
      const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      const re = new RegExp(`(require\\(|from\\s+|import\\()\\s*['"]${escaped}(/[^'"]*)?['"]`)
      return grepFiles(files.filter((f) => CODE_FILE.test(f)), re)
    },
  }

  const replace_lines: Tool = {
    name: 'replace_lines',
    description: 'Replace a range of lines in an existing file. old_text must be the current text of these lines, copied from read_file without the line numbers. Line numbers after the change shift, so read the file again before the next change in it.',
    schema: z.strictObject({ path: z.string(), from_line: lineNumber, to_line: lineNumber, old_text: z.string(), new_text: z.string() }),
    run: async ({ path, from_line, to_line, old_text, new_text }) => {
      if (!files.includes(path)) throw new Error('No such file')
      if (new_text.includes('****')) throw new Error('new_text contains a masked secret value')
      const lines = (await read(path)).split('\n')
      if (to_line < from_line || to_line > lines.length) throw new Error(`No such lines, the file has ${lines.length}`)
      const current = lines.slice(from_line - 1, to_line).join('\n')
      if (old_text.trim() !== current.trim() && old_text.trim() !== maskSecrets(current).trim()) {
        throw new Error('old_text does not match these lines. They are now:\n' + maskSecrets(current))
      }
      lines.splice(from_line - 1, to_line - from_line + 1, ...(new_text ? new_text.split('\n') : []))
      await writeFile(resolve(root, path), lines.join('\n'))
      const from = Math.max(1, from_line - 5)
      return 'Changed. The code there is now:\n' + maskSecrets(lines.slice(from - 1, from_line + new_text.split('\n').length + 5).map((l, i) => `${from + i}: ${l}`).join('\n'))
    },
  }

  return { list_files, read_file, grep, list_routes, find_usages, replace_lines, read }
}
