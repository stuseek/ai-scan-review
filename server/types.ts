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
  reviewedBy?: string // agent id, or 'user' when a person marked it: agents never change that
  validation?: string // why the Validator accepted or refuted a finding of another agent
  known?: boolean // already found in the previous scan of this repository
  foundBy?: string // the agent found it, not a scanner
  // set by the actions on the finding page
  recheck?: Check & { at: string }
  patch?: { summary: string; diff: string; check: Check; prUrl?: string }
}

// Is the problem still in the code?
export type Check = { verdict: 'fixed' | 'present' | 'unsure'; reason: string; breaksCode?: boolean }

export type ScanSettings = {
  rounds: number // iterations planned by the lead
  brainstormRounds: number // extra iterations with the Brainstormer, when the lead has no ideas left
}

export type ScanStats = { open: number; new: number; fixed: number }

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
