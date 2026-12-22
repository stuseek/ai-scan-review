import Database from 'better-sqlite3'
import { randomUUID } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { Finding, Report } from './types.js'

const path = process.env.DB_PATH ?? 'data/scans.db'
mkdirSync(dirname(path), { recursive: true })
const db = new Database(path)
db.pragma('journal_mode = WAL')
db.exec(`
  CREATE TABLE IF NOT EXISTS scans (
    id TEXT PRIMARY KEY,
    repo_url TEXT NOT NULL,
    status TEXT NOT NULL,
    error TEXT,
    findings TEXT NOT NULL DEFAULT '[]',
    report TEXT,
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

// scans that were running when the server stopped will never finish
db.prepare("UPDATE scans SET status = 'failed', error = 'Server restarted during the scan' WHERE status NOT IN ('done', 'failed')").run()

export type Scan = {
  id: string
  repoUrl: string
  status: string
  error: string | null
  findings: Finding[]
  report: Report | null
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

export function createScan(repoUrl: string) {
  const id = randomUUID()
  db.prepare('INSERT INTO scans (id, repo_url, status, created_at) VALUES (?, ?, ?, ?)').run(id, repoUrl, 'queued', new Date().toISOString())
  return id
}

export function updateScan(id: string, fields: { status?: string; error?: string; findings?: Finding[]; report?: Report; finishedAt?: string }) {
  const columns = Object.entries({
    status: fields.status,
    error: fields.error,
    findings: fields.findings && JSON.stringify(fields.findings),
    report: fields.report && JSON.stringify(fields.report),
    finished_at: fields.finishedAt,
  }).filter(([, value]) => value !== undefined)
  const set = columns.map(([name]) => name + ' = ?').join(', ')
  db.prepare(`UPDATE scans SET ${set} WHERE id = ?`).run(...columns.map(([, value]) => value), id)
}

export function getScan(id: string): Scan | null {
  const row: any = db.prepare('SELECT * FROM scans WHERE id = ?').get(id)
  if (!row) return null
  return {
    id: row.id,
    repoUrl: row.repo_url,
    status: row.status,
    error: row.error,
    findings: JSON.parse(row.findings),
    report: row.report && JSON.parse(row.report),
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

export function listScans() {
  const rows: any[] = db.prepare('SELECT id, repo_url, status, report, created_at FROM scans ORDER BY created_at DESC LIMIT 50').all()
  return rows.map((r) => ({
    id: r.id,
    repoUrl: r.repo_url,
    status: r.status,
    risk: r.report ? JSON.parse(r.report).risk : null,
    createdAt: r.created_at,
  }))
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
