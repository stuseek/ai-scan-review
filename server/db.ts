import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Finding, Report, ScanSettings, ScanStats } from './types.js'

const path = process.env.DB_PATH ?? 'data/scans.db'
mkdirSync(dirname(path), { recursive: true })
export const db = new Database(path)
db.pragma('journal_mode = WAL')
db.exec(`
  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    repo_url TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    findings TEXT NOT NULL DEFAULT '[]',
    report TEXT,
    settings TEXT NOT NULL,
    fixed TEXT NOT NULL DEFAULT '[]',
    stats TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
  );
  CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id TEXT NOT NULL,
    agent TEXT NOT NULL,
    type TEXT NOT NULL,
    data TEXT NOT NULL,
    at TEXT NOT NULL
  );
  CREATE INDEX IF NOT EXISTS events_by_scan ON events (scan_id, id);
  CREATE TABLE IF NOT EXISTS agent_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id TEXT NOT NULL,
    label TEXT NOT NULL,
    agent TEXT NOT NULL,
    model TEXT NOT NULL,
    status TEXT NOT NULL,
    system TEXT NOT NULL,
    prompt TEXT NOT NULL,
    transcript TEXT NOT NULL DEFAULT '[]',
    result TEXT,
    input_tokens INTEGER NOT NULL DEFAULT 0,
    output_tokens INTEGER NOT NULL DEFAULT 0,
    cost REAL NOT NULL DEFAULT 0,
    started_at TEXT NOT NULL,
    finished_at TEXT
  );
  CREATE TABLE IF NOT EXISTS fixes (
    finding_id TEXT NOT NULL,
    scan_id TEXT NOT NULL,
    base_commit TEXT NOT NULL,
    files TEXT NOT NULL,
    PRIMARY KEY (scan_id, finding_id)
  );
`)

export type Scan = {
  id: string
  repoUrl: string
  status: string
  error: string | null
  findings: Finding[]
  report: Report | null
  settings: ScanSettings
  fixed: Finding[] // in the previous scan, but not in this one
  number: number // 1 = the first scan of this repository
  createdAt: string
  finishedAt: string | null
}

export type ScanEvent = {
  id: number
  scanId: string
  agent: string
  type: string
  data: Record<string, unknown>
  at: string
}

export function createScan(repoUrl: string, settings: ScanSettings) {
  const id = randomUUID()
  db.prepare('INSERT INTO scans (id, repo_url, status, settings, created_at) VALUES (?, ?, ?, ?, ?)').run(id, repoUrl, 'queued', JSON.stringify(settings), new Date().toISOString())
  return id
}

export function updateScan(id: string, fields: { status?: string; error?: string; findings?: Finding[]; report?: Report; fixed?: Finding[]; stats?: ScanStats; finishedAt?: string }) {
  const columns = Object.entries({
    status: fields.status,
    error: fields.error,
    findings: fields.findings && JSON.stringify(fields.findings),
    report: fields.report && JSON.stringify(fields.report),
    fixed: fields.fixed && JSON.stringify(fields.fixed),
    stats: fields.stats && JSON.stringify(fields.stats),
    finished_at: fields.finishedAt,
  }).filter(([, value]) => value !== undefined)
  const set = columns.map(([name]) => name + ' = ?').join(', ')
  db.prepare(`UPDATE scans SET ${set} WHERE id = ?`).run(...columns.map(([, value]) => value), id)
}

const NUMBER = '(SELECT COUNT(*) FROM scans b WHERE lower(b.repo_url) = lower(s.repo_url) AND b.created_at <= s.created_at) AS number'

export function getScan(id: string): Scan | null {
  const row: any = db.prepare(`SELECT s.*, ${NUMBER} FROM scans s WHERE id = ?`).get(id)
  if (!row) return null
  return {
    id: row.id,
    repoUrl: row.repo_url,
    status: row.status,
    error: row.error,
    findings: JSON.parse(row.findings),
    report: row.report && JSON.parse(row.report),
    settings: JSON.parse(row.settings),
    fixed: JSON.parse(row.fixed),
    number: row.number,
    createdAt: row.created_at,
    finishedAt: row.finished_at,
  }
}

export function updateFinding(scanId: string, findingId: string, fields: Partial<Finding>) {
  const findings = getScan(scanId)!.findings.map((f) => (f.id === findingId ? { ...f, ...fields } : f))
  updateScan(scanId, { findings })
}

// The changed files of a proposed fix, kept until the user opens the PR.
export type FixFiles = { baseCommit: string; files: { path: string; content: string }[] }

export function saveFix(scanId: string, findingId: string, fix: FixFiles) {
  db.prepare('INSERT OR REPLACE INTO fixes (scan_id, finding_id, base_commit, files) VALUES (?, ?, ?, ?)').run(scanId, findingId, fix.baseCommit, JSON.stringify(fix.files))
}

export function getFix(scanId: string, findingId: string): FixFiles | null {
  const row: any = db.prepare('SELECT * FROM fixes WHERE scan_id = ? AND finding_id = ?').get(scanId, findingId)
  return row && { baseCommit: row.base_commit, files: JSON.parse(row.files) }
}

// Scans and agents that were running when the server stopped will never finish.
export function failInterrupted() {
  const message = 'The server restarted'
  const at = new Date().toISOString()
  for (const run of db.prepare("SELECT id, scan_id, label FROM agent_runs WHERE status = 'running'").all() as any[]) {
    db.prepare("UPDATE agent_runs SET status = 'failed', finished_at = ? WHERE id = ?").run(at, run.id)
    addEvent(run.scan_id, run.label, 'failed', { runId: run.id, message })
  }
  for (const { id } of db.prepare("SELECT id FROM scans WHERE status NOT IN ('done', 'failed')").all() as any[]) {
    updateScan(id, { status: 'failed', error: message, finishedAt: at })
    addEvent(id, 'pipeline', 'failed', { message })
  }
}

// The newest finished scan of the same repository.
export function previousScan(repoUrl: string) {
  const row: any = db.prepare("SELECT id FROM scans WHERE lower(repo_url) = lower(?) AND status = 'done' ORDER BY created_at DESC LIMIT 1").get(repoUrl)
  return row && getScan(row.id)
}

export function isScanning(repoUrl: string) {
  return !!db.prepare("SELECT 1 FROM scans WHERE lower(repo_url) = lower(?) AND status NOT IN ('done', 'failed')").get(repoUrl)
}

// A project in the UI is all scans of one repository, so there is no separate table for it.
export function listScans() {
  const rows: any[] = db
    .prepare(`SELECT s.id, s.repo_url, s.status, s.report, s.settings, s.stats, s.created_at, s.finished_at, ${NUMBER},
      (SELECT SUM(cost) FROM agent_runs r WHERE r.scan_id = s.id) AS cost,
      (SELECT COUNT(*) FROM events e WHERE e.scan_id = s.id AND e.type = 'round') AS iterations
      FROM scans s ORDER BY s.created_at DESC`)
    .all()
  return rows.map((r) => ({
    id: r.id,
    repoUrl: r.repo_url,
    number: r.number,
    status: r.status,
    risk: r.report ? JSON.parse(r.report).risk : null,
    settings: JSON.parse(r.settings),
    stats: r.stats && JSON.parse(r.stats),
    cost: r.cost,
    iterations: r.iterations,
    createdAt: r.created_at,
    finishedAt: r.finished_at,
  }))
}

export function agentStats() {
  return db
    .prepare(`SELECT agent, COUNT(*) AS runs, SUM(status = 'failed') AS failed, AVG(cost) AS cost,
      AVG((julianday(finished_at) - julianday(started_at)) * 86400) AS seconds FROM agent_runs GROUP BY agent`)
    .all() as { agent: string; runs: number; failed: number; cost: number; seconds: number }[]
}

export function addEvent(scanId: string, agent: string, type: string, data: Record<string, unknown>): ScanEvent {
  const at = new Date().toISOString()
  const { lastInsertRowid } = db
    .prepare('INSERT INTO events (scan_id, agent, type, data, at) VALUES (?, ?, ?, ?, ?)')
    .run(scanId, agent, type, JSON.stringify(data), at)
  return { id: Number(lastInsertRowid), scanId, agent, type, data, at }
}

export function getEvents(scanId: string, afterId = 0): ScanEvent[] {
  const rows: any[] = db.prepare('SELECT * FROM events WHERE scan_id = ? AND id > ? ORDER BY id').all(scanId, afterId)
  return rows.map((r) => ({ id: r.id, scanId: r.scan_id, agent: r.agent, type: r.type, data: JSON.parse(r.data), at: r.at }))
}

// Full log of one agent run: system prompt, task, every message and tool result, tokens and cost.
export function startRun(scanId: string, label: string, agent: string, model: string, system: string, prompt: string) {
  const { lastInsertRowid } = db
    .prepare("INSERT INTO agent_runs (scan_id, label, agent, model, status, system, prompt, started_at) VALUES (?, ?, ?, ?, 'running', ?, ?, ?)")
    .run(scanId, label, agent, model, system, prompt, new Date().toISOString())
  return Number(lastInsertRowid)
}

export function saveRun(id: number, run: { status: string; transcript: unknown[]; result?: unknown; inputTokens: number; outputTokens: number; cost: number }) {
  const finished = run.status === 'running' ? null : new Date().toISOString()
  db.prepare('UPDATE agent_runs SET status = ?, transcript = ?, result = ?, input_tokens = ?, output_tokens = ?, cost = ?, finished_at = ? WHERE id = ?').run(
    run.status,
    JSON.stringify(run.transcript),
    run.result === undefined ? null : JSON.stringify(run.result),
    run.inputTokens,
    run.outputTokens,
    run.cost,
    finished,
    id,
  )
}

export function listRuns(scanId: string) {
  return db
    .prepare('SELECT id, label, agent, model, status, input_tokens, output_tokens, cost, started_at, finished_at FROM agent_runs WHERE scan_id = ? ORDER BY id')
    .all(scanId)
}

export function getRunLog(id: number) {
  const row: any = db.prepare('SELECT * FROM agent_runs WHERE id = ?').get(id)
  if (!row) return null
  return { ...row, transcript: JSON.parse(row.transcript), result: row.result && JSON.parse(row.result) }
}
