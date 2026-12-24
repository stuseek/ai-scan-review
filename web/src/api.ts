import type { Finding, Report, ScanSettings, ScanStats, Severity } from '../../server/types'
export type { Finding, Report, ScanSettings, Severity }

export type ScanSummary = {
  id: string
  repoUrl: string
  number: number
  status: string
  risk: string | null
  settings: ScanSettings
  stats: ScanStats | null
  cost: number | null
  iterations: number
  createdAt: string
  finishedAt: string | null
}

export type Scan = {
  id: string
  repoUrl: string
  status: string
  error: string | null
  findings: Finding[]
  report: Report | null
  settings: ScanSettings
  fixed: Finding[]
  number: number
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

export type AgentInfo = { id: string; role: 'lead' | 'brainstormer' | 'specialist' | 'validator' | 'planner' | 'action'; name: string; model: string; goal: string; owasp: string; tools: string[]; prompt: string }

export type Meta = {
  agentsEnabled: boolean
  canOpenPr: boolean
  models: { lead: string; agents: string }
  agents: AgentInfo[]
  agentStats: { agent: string; runs: number; failed: number; cost: number; seconds: number }[]
  scanners: { id: string; name: string; how: string }[]
  tools: { name: string; description: string }[]
  rules: { scanner: string; id: string; title: string; severity: Severity; fix: string; pattern: string }[]
  context: { name: string; detail: string }[]
  guardrails: { name: string; detail: string }[]
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch('/api' + path, init)
  const body = await res.json()
  if (!res.ok) throw new Error(body.error ?? res.statusText)
  return body as T
}

const post = <T>(path: string, body: unknown = {}) =>
  api<T>(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

export const sendKey = (key: string) => post('/key', { key })
export const startScan = (repoUrl: string, settings: ScanSettings) => post<{ id: string }>('/scans', { repoUrl, ...settings })
export const stopScan = (id: string) => post(`/scans/${id}/stop`)

export const findingAction = (scanId: string, findingId: string, action: 'revalidate' | 'fix' | 'pr' | 'mark', body = {}) =>
  post(`/scans/${scanId}/findings/${findingId}/${action}`, body)
