import { readFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import { z } from 'zod'
import { maskSecrets } from '../scanners/secrets.js'
import type { Tool } from './loop.js'

export const MAX_LINES = 250
const CODE_FILE = /\.(js|jsx|ts|tsx|mjs|cjs)$/
const LOCK_FILE = /(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/
const ROUTE = /\b(app|router|server|api)\.(get|post|put|patch|delete|all)\(\s*['"`]([^'"`]+)['"`]/i
const MOUNT = /\.use\(\s*['"`]([^'"`]+)['"`]\s*,\s*([\w.]+)/

// The agents' tools. They only read the downloaded repo: paths can't leave it,
// nothing is executed, and secret values are masked before the model sees them.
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
      from_line: z.number().describe('First line, starting at 1'),
      to_line: z.number().describe('Last line'),
    }),
    run: async ({ path, from_line, to_line }) => {
      const lines = (await read(path)).split('\n')
      const from = Math.max(1, from_line)
      const to = Math.min(lines.length, to_line, from + MAX_LINES - 1)
      const body = lines.slice(from - 1, to).map((line, i) => `${from + i}: ${line}`).join('\n')
      return `<file path="${path}" lines="${from}-${to}" total="${lines.length}">\n${maskSecrets(body)}\n</file>`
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

  return { list_files, read_file, grep, list_routes, find_usages, read }
}
