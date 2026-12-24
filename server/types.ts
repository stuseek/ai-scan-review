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
  package?: { name: string; version: string; dev: boolean; direct: boolean; fixedIn?: string }
  // set by the agents
  verdict?: 'confirmed' | 'false_positive' | 'unsure'
  reason?: string
  reviewedBy?: string // agent id, or 'user' when a person marked it: agents never change that
  note?: string // why the user marked it
  validation?: string // why the Validator accepted or refuted a finding of another agent
  duplicateOf?: string // the Lead merged it into this finding, so it is shown there and not counted
  known?: boolean // already found in the previous scan of this repository
  foundBy?: string // the agent found it, not a scanner
  // set by the actions on the finding page
  recheck?: Check & { at: string }
  patch?: { summary: string; diff: string; check: Check; prUrl?: string }
}

// Only a fix that passed its check can become a pull request. For a package, breaksCode is just a warning about a big version step.
export const fixAccepted = ({ patch, package: pkg }: Finding) => patch?.check.verdict === 'fixed' && (!patch.check.breaksCode || !!pkg)

// Is the problem still in the code?
export type Check = { verdict: 'fixed' | 'present' | 'unsure'; reason: string; breaksCode?: boolean }

export type ScanSettings = {
  rounds: number // iterations planned by the lead
  demo?: boolean // the recorded scan that comes with the app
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
  outdated?: boolean // the user marked findings after the agents wrote the text
}
