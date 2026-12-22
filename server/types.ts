export type Severity = 'critical' | 'high' | 'medium' | 'low'
export type Category = 'dependency' | 'secret' | 'code' | 'ci'

export const SEVERITIES: Severity[] = ['critical', 'high', 'medium', 'low']

export type Finding = {
  id: string
  category: Category
  rule: string
  title: string
  severity: Severity
  file: string
  line?: number
  snippet?: string
  details?: string
  fix: string
  package?: { name: string; version: string; dev: boolean; direct: boolean }
  // set by the agents
  verdict?: 'confirmed' | 'false_positive' | 'unsure'
  reason?: string
  reviewedBy?: string
  foundBy?: string // the agent found it, not a scanner
  // set by the actions on the finding page
  recheck?: Check & { at: string }
  patch?: { summary: string; diff: string; check: Check; prUrl?: string }
}

// Is the problem still in the code?
export type Check = { verdict: 'fixed' | 'present' | 'unsure'; reason: string; breaksCode?: boolean }

export type Rule = {
  id: string
  title: string
  severity: Severity
  pattern: RegExp
  fix: string
}

export type Report = {
  risk: Severity | 'none'
  summary: string
  topRisks: { findingId: string; title: string; why: string; fix: string }[]
  nextSteps: string[]
  pentestPlan: { findingId: string; endpoint: string; parameter: string; auth: string; check: string }[]
  byAgents: boolean
}
