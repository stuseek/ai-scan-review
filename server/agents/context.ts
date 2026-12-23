import { rank } from '../report.js'
import type { Finding } from '../types.js'

// The shared memory of a scan. Agents do not see each other's conversations:
// each one starts fresh and gets a short brief made from this.
//
// Facts are kept word for word: findings, verdicts, the user's marks, files already read.
// The story of old tasks is what grows, so the Lead shortens it into notes (see compact).
export type Memory = {
  findings: Finding[]
  filesRead: Record<string, Set<string>> // agent id -> files
  tasks: Task[] // the newest tasks, in full
  notes: Notes // older tasks, shortened
}
export type Task = { round: number; agent: string; task: string; outcome: string }
export type Notes = { tasks: number; checked: string[]; leads: string[] }

export const newMemory = (findings: Finding[]): Memory => ({ findings, filesRead: {}, tasks: [], notes: { tasks: 0, checked: [], leads: [] } })

export const COMPACT_OVER = 6_000 // tokens of task history
export const KEEP_TASKS = 10 // the newest ones always stay in full

export const tokens = (text: string) => Math.ceil(text.length / 4) // close enough to decide when to compact

const place = (f: Finding) => f.file + (f.line ? ':' + f.line : '')
const short = (text: string, max: number) => (text.length > max ? text.slice(0, max) + '…' : text)
const list = (title: string, items: string[]) => (items.length ? [title, ...items].join('\n') : '')

export const line = (f: Finding) => `${f.id} | ${f.severity} | ${f.title} | ${place(f)}${f.package?.dev ? ' | dev dependency' : ''}`

export function describe(f: Finding) {
  return [
    line(f),
    f.snippet && '  code: ' + f.snippet,
    f.details && '  details: ' + short(f.details.replaceAll('\n', '; '), 400),
    f.foundBy && '  claim: ' + short(f.reason ?? '', 500),
  ].filter(Boolean).join('\n')
}

// Every finding is here, also in a long scan. Low ones and packages take less space. "only" limits it to one area.
export function known(memory: Memory, only: (f: Finding) => boolean = () => true) {
  const findings = memory.findings.filter((f) => f.verdict && only(f))
  const open = rank(findings)
  const code = open.filter((f) => !f.package)
  const wrong = findings.filter((f) => f.verdict === 'false_positive' && !f.package)

  const lowByFile = Map.groupBy(code.filter((f) => f.severity === 'low'), (f) => f.file)
  const versions = Map.groupBy(open.filter((f) => f.package), (f) => f.package!.name)
  return [
    list('Already known, most severe first:', code.filter((f) => f.severity !== 'low').map((f) => `${line(f)} | ${f.verdict}`)) || 'Already known: nothing serious yet',
    list('Already known, low severity:', [...lowByFile].map(([file, fs]) => `${file}: ${fs.map((f) => f.title + (f.line ? ` (${f.line})` : '')).join('; ')}`)),
    versions.size ? 'Vulnerable packages, all known: ' + [...versions].map(([name, fs]) => name + ' ' + fs.map((f) => f.package!.version).join(', ')).join('; ') : '',
    list('Checked and not a problem, do not report again:', wrong.map((f) => {
      const why = f.reviewedBy === 'user' ? 'marked by the user: ' + (f.note || 'no reason given') : short(f.validation ?? f.reason ?? '', 150)
      return `${f.title} | ${place(f)} | ${why}`
    })),
  ].filter(Boolean).join('\n\n')
}

const taskLine = (t: Task) => `${t.round}. ${t.agent}: ${t.task} -> ${t.outcome}`

function files(paths: Set<string>) {
  if (paths.size <= 80) return [...paths].join(', ')
  const folders = Map.groupBy(paths, (p) => p.split('/').slice(0, -1).join('/') || '.')
  return [...folders].map(([folder, fs]) => `${folder}/ (${fs.length} files)`).join(', ')
}

// What was tried. Only the Lead and the Brainstormer need it.
export function history({ filesRead, tasks, notes }: Memory) {
  return [
    list('Files already read:', Object.entries(filesRead).map(([agent, paths]) => `${agent}: ${files(paths)}`)),
    list(`Checked earlier (${notes.tasks} older tasks, shortened):`, notes.checked.map((n) => '- ' + n)),
    list('Open leads from earlier tasks:', notes.leads.map((n) => '- ' + n)),
    list('Newest tasks:', tasks.map(taskLine)),
  ].filter(Boolean).join('\n\n') || 'No tasks have been done yet.'
}

// When the task history gets long, "shorten" turns the older tasks into notes. If that fails, nothing is lost: the tasks stay.
export async function compact(memory: Memory, shorten: (prompt: string) => Promise<{ checked: string[]; leads: string[] }>) {
  const old = memory.tasks.slice(0, -KEEP_TASKS)
  const before = tokens(history(memory))
  if (!old.length || tokens(memory.tasks.map(taskLine).join('\n')) < COMPACT_OVER) return null

  const { notes } = memory
  const { checked, leads } = await shorten([
    `Shorten these ${old.length} tasks.`,
    list('Notes so far:', notes.checked.map((n) => '- ' + n)),
    list('Open leads so far:', notes.leads.map((n) => '- ' + n)),
    list('Tasks to add:', old.map(taskLine)),
  ].filter(Boolean).join('\n\n'))
  memory.notes = { tasks: notes.tasks + old.length, checked, leads }
  memory.tasks = memory.tasks.slice(-KEEP_TASKS)
  return { tasks: old.length, before, after: tokens(history(memory)) }
}
