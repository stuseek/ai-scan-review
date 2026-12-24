import type { Scan } from '../server/db.js'
import { SEVERITIES, type Finding } from '../server/types.js'

const VERDICTS = { confirmed: 'Confirmed', false_positive: 'False positive', unsure: 'Unsure' }

// text from a model or a repository must not break the table
const cell = (text: string) => text.replace(/[\\|<>`*_[\]]/g, '\\$&').replace(/\s+/g, ' ').trim()

const table = (columns: string[], rows: string[][]) =>
  [columns, columns.map(() => '---'), ...rows.map((r) => r.map(cell))].map((r) => `| ${r.join(' | ')} |`).join('\n')

const folded = (title: string, body: string) => `<details>\n<summary>${title}</summary>\n\n${body}\n\n</details>`

// The results of a scan as one page
export function markdownReport(scan: Scan) {
  const report = scan.report!
  const findings = scan.findings
    .filter((f) => !f.duplicateOf)
    .sort((a, b) => SEVERITIES.indexOf(a.severity) - SEVERITIES.indexOf(b.severity))
  const open = findings.filter((f) => f.verdict !== 'false_positive')
  const code = open.filter((f) => !f.package && f.verdict === 'confirmed')
  const unsure = open.filter((f) => !f.package && f.verdict !== 'confirmed')
  const packages = open.filter((f) => f.package)
  const wrong = findings.filter((f) => f.verdict === 'false_positive')
  const fixes = findings.filter((f) => f.patch)

  const place = (f: Finding) => f.file + (f.line ? ':' + f.line : '')
  const list = (rows: Finding[]) => table(['Severity', 'Finding', 'Place', 'Found by'], rows.map((f) => [f.severity, f.title, place(f), f.foundBy ? 'agent' : 'scanner']))

  return `# Scan of ${scan.repoUrl.replace('https://github.com/', '')}

Risk: **${report.risk}**. Open findings: ${open.length} (${SEVERITIES.map((s) => `${open.filter((f) => f.severity === s).length} ${s}`).join(', ')}). False positives: ${wrong.length}.

${cell(report.summary)}

## Fix first

${report.topRisks.map((r, i) => `${i + 1}. **${cell(r.title)}**<br>${cell(r.why)}<br>Fix: ${cell(r.fix)}`).join('\n')}

## Next steps

${report.nextSteps.map((s, i) => `${i + 1}. ${cell(s)}`).join('\n')}

## Confirmed in code and configuration

${list(code)}

## Proposed fixes

${fixes.map((f) => folded(`${cell(f.title)} (${cell(place(f))})`, `${cell(f.patch!.summary)}\n\n~~~~diff\n${f.patch!.diff.trimEnd()}\n~~~~\n\nCheck after the fix: **${f.patch!.check.verdict}**. ${cell(f.patch!.check.reason)} Tests were not run.`)).join('\n\n')}

## Retest plan

${folded(`${report.pentestPlan.length} checks`, table(['Endpoint', 'Parameter', 'Login', 'After the fix'], report.pentestPlan.map((p) => [p.endpoint, p.parameter, p.auth, p.check])))}

## The rest

${folded(`Packages with known vulnerabilities (${packages.length})`, table(['Severity', 'Package', 'Dependency', 'Fixed in', 'Verdict'], packages.map((f) => [f.severity, `${f.package!.name}@${f.package!.version}`, `${f.package!.direct ? 'direct' : 'transitive'}${f.package!.dev ? ', dev' : ''}`, f.package!.fixedIn ?? '', f.verdict ? VERDICTS[f.verdict] : 'Not reviewed'])))}

${folded(`Unsure (${unsure.length})`, list(unsure))}

${folded(`False positives (${wrong.length})`, table(['Finding', 'Place', 'Why'], wrong.map((f) => [f.title, place(f), f.validation ?? f.reason ?? ''])))}
`
}
