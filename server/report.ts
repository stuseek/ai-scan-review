import { SEVERITIES, type Finding, type Report } from './types.js'

const CATEGORY_ORDER = { secret: 0, code: 1, dependency: 2, ci: 3 }

// Open findings, most severe first. Dev dependencies count one level lower, they don't ship to production.
export function rank(findings: Finding[]) {
  const level = (f: Finding) => SEVERITIES.indexOf(f.severity) + (f.package?.dev ? 1 : 0)
  return findings
    .filter((f) => f.verdict !== 'false_positive' && !f.duplicateOf)
    .sort((a, b) => level(a) - level(b) || CATEGORY_ORDER[a.category] - CATEGORY_ORDER[b.category])
}

// Report without AI: ranking and fixes come from the rules only.
export function basicReport(findings: Finding[]): Report {
  const ranked = rank(findings)
  const counts = SEVERITIES.map((s) => `${ranked.filter((f) => f.severity === s).length} ${s}`).join(', ')
  return {
    risk: ranked[0]?.severity ?? 'none',
    summary: ranked.length
      ? `${ranked.length} issues found (${counts}). Ranked by severity only, without a report from the agents.`
      : 'The rules found no issues.',
    topRisks: ranked.slice(0, 3).map((f) => ({
      findingId: f.id,
      title: f.title,
      why: `${f.severity} ${f.category} issue in ${f.file}${f.line ? ':' + f.line : ''}`,
      fix: f.fix,
    })),
    nextSteps: [...new Set(ranked.map((f) => f.fix))].slice(0, 5),
    pentestPlan: [],
    byAgents: false,
  }
}
