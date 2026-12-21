import type { Rule } from '../types.js'
import { matchRules } from './files.js'

const CODE_FILE = /\.(js|jsx|ts|tsx|mjs|cjs)$/

export const codeRules: Rule[] = [
  { id: 'eval', title: 'eval() call', severity: 'high', pattern: /\beval\s*\(/, fix: 'Do not run strings as code. Use JSON.parse or a lookup table.' },
  { id: 'new-function', title: 'Function built from a string', severity: 'high', pattern: /\bnew Function\s*\(/, fix: 'Do not build functions from strings.' },
  { id: 'command-injection', title: 'Shell command built from a variable', severity: 'high', pattern: /\bexec(Sync)?\s*\(\s*(`[^`]*\$\{|["'][^"']*["']\s*\+)/, fix: 'Use execFile or spawn with an argument array, and validate the input.' },
  { id: 'sql-concat', title: 'SQL query built by string concatenation', severity: 'high', pattern: /\b(select|insert into|update|delete from)\b.*\b(from|where|set|values)\b.*(["'`]\s*\+|\$\{)/i, fix: 'Use parameterized queries or a query builder.' },
  { id: 'nosql-injection', title: 'Request data passed straight into a database query', severity: 'high', pattern: /\.(find|findOne|update|updateOne|deleteOne|where)\(\s*(\{[^}]*)?req\.(body|query|params)/, fix: 'Check types (for example with a schema) before using request data in a query.' },
  { id: 'path-traversal', title: 'File path built from request data', severity: 'high', pattern: /(readFile|readFileSync|createReadStream|sendFile|download)\([^)]*req\.(query|params|body)/, fix: 'Resolve the path and check that it stays inside an allowed folder.' },
  { id: 'prototype-pollution', title: 'Request data deep-merged into an object', severity: 'high', pattern: /(_\.merge|_\.defaultsDeep|_\.set|\bmerge|\bextend)\([^)]*req\.(body|query)/, fix: 'Do not deep-merge request data. Pick the allowed fields, or block __proto__ and constructor keys.' },
  { id: 'open-redirect', title: 'Redirect to a URL from request data', severity: 'medium', pattern: /redirect\(\s*req\.(query|body|params)/, fix: 'Redirect only to relative paths or to an allowlist of hosts.' },
  { id: 'unsafe-deserialize', title: 'Unsafe deserialization', severity: 'critical', pattern: /\bunserialize\s*\(/, fix: 'Do not deserialize untrusted data with libraries that can run code.' },
  { id: 'jwt-hardcoded-secret', title: 'JWT signed with a hardcoded secret', severity: 'high', pattern: /jwt\.(sign|verify)\([^,]+,\s*["'][^"']+["']/, fix: 'Load the signing secret from env and rotate it.' },
  { id: 'tls-disabled', title: 'TLS certificate check disabled', severity: 'medium', pattern: /rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED/, fix: 'Keep certificate checks on. Add the CA instead.' },
  { id: 'weak-random', title: 'Math.random() used for a security value', severity: 'medium', pattern: /(token|secret|password|session|nonce|salt)\w*\s*[:=].*Math\.random\(/i, fix: 'Use crypto.randomBytes or crypto.randomUUID.' },
  { id: 'cors-any', title: 'CORS allows any origin', severity: 'medium', pattern: /origin\s*:\s*["']\*["']|Access-Control-Allow-Origin["']?\s*,\s*["']\*["']/, fix: 'Allow only the origins you trust.' },
  { id: 'xss-html', title: 'Raw HTML inserted into the page', severity: 'medium', pattern: /dangerouslySetInnerHTML|\.innerHTML\s*=|\$\(.+\)\.html\(/, fix: 'Escape the value, or sanitize it with DOMPurify.' },
  { id: 'weak-hash', title: 'MD5 or SHA-1 used for hashing', severity: 'low', pattern: /createHash\(\s*["'](md5|sha1)["']/, fix: 'Use SHA-256. For passwords use bcrypt, scrypt or argon2.' },
]

export function scanCode(dir: string, files: string[]) {
  return matchRules(dir, files.filter((f) => CODE_FILE.test(f)), codeRules, 'code')
}
