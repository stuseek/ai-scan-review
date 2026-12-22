import type { Finding, Report, Severity } from '../../server/types'
export type { Finding, Report, Severity }

export type ScanSummary = { id: string; repoUrl: string; status: string; risk: string | null; createdAt: string }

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

export type ScanEvent = { id: number; scanId: string; agent: string; type: string; data: Record<string, any>; at: string }

export type Run = {
  id: number
  label: string
  agent: string
  model: string
  status: string
  input_tokens: number
  output_tokens: number
  cost: number
  started_at: string
  finished_at: string | null
}

export type AgentInfo = { id: string; role: 'lead' | 'specialist' | 'planner' | 'action'; name: string; model: string; goal: string; owasp: string; tools: string[] }

export type Meta = {
  agentsEnabled: boolean
  canOpenPr: boolean
  models: { lead: string; agents: string }
  agents: AgentInfo[]
  scanners: { id: string; name: string; how: string }[]
  tools: { name: string; description: string }[]
  rules: { scanner: string; id: string; title: string; severity: Severity; fix: string; pattern: string }[]
  guardrails: { name: string; detail: string }[]
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api' + path, init)
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body as T
}

export const startScan = (repoUrl: string) =>
  api<{ id: string }>('/scans', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repoUrl }) })

export const findingAction = (scanId: string, findingId: string, action: 'revalidate' | 'fix' | 'pr') =>
  api(`/scans/${scanId}/findings/${findingId}/${action}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' })
