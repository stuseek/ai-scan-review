import { rank } from '../report.js'
import type { Finding } from '../types.js'

// The shared memory of a scan. Agents do not see each other's conversations:
// each one starts fresh and gets a short brief made from this.
export type Memory = {
  findings: Finding[]
  tasks: { round: number; agent: string; task: string; outcome: string }[]
}

const MAX_FINDINGS = 60
const MAX_TASKS = 40

const place = (f: Finding) => f.file + (f.line ? ':' + f.line : '')
const short = (text: string, max: number) => (text.length > max ? text.slice(0, max) + '…' : text)

export const line = (f: Finding) => `${f.id} | ${f.severity} | ${f.title} | ${place(f)}${f.package?.dev ? ' | dev dependency' : ''}`

export function describe(f: Finding) {
  return [
    line(f),
    f.snippet && '  code: ' + f.snippet,
    f.details && '  details: ' + short(f.details.replaceAll('\n', '; '), 400),
    f.foundBy && '  claim: ' + short(f.reason ?? '', 500),
  ].filter(Boolean).join('\n')
}

const list = (title: string, items: string[], max: number) =>
  items.length ? [title, ...items.slice(0, max), items.length > max ? `... and ${items.length - max} more` : ''].filter(Boolean).join('\n') : title + ' none'

// What is already found and tried. "only" limits the findings to one area.
export function brief(memory: Memory, only: (f: Finding) => boolean = () => true) {
  const findings = memory.findings.filter((f) => f.verdict && only(f))
  const open = rank(findings.filter((f) => f.verdict !== 'false_positive'))
  const code = open.filter((f) => !f.package)
  const packages = open.filter((f) => f.package)
  const wrong = findings.filter((f) => f.verdict === 'false_positive' && !f.package)
  return [
    list('Already known, most severe first:', code.map((f) => `${line(f)} | ${f.verdict}`), MAX_FINDINGS),
    packages.length ? list(`Vulnerable packages (${packages.length}):`, packages.map((f) => f.title), 15) : '',
    list('Checked and not a problem, do not report again:', wrong.map((f) => `${f.title} | ${place(f)}${f.reviewedBy === 'user' ? ' | marked by the user: ' + (f.note || 'no reason given') : ''}`), MAX_FINDINGS),
    list('Tasks already done:', memory.tasks.slice(-MAX_TASKS).map((t) => `${t.round}. ${t.agent}: ${short(t.task, 200)} -> ${short(t.outcome, 300)}`), MAX_TASKS),
  ].filter(Boolean).join('\n\n')
}
