import { expect, it } from 'vitest'
import { updateReport } from './report.js'
import type { Finding, Report } from './types.js'

const f = (id: string, more: Partial<Finding> = {}): Finding => ({ id, category: 'code', rule: 'r', title: id, severity: 'high', file: 'a.js', fix: 'f', verdict: 'confirmed', ...more })
const report: Report = { risk: 'high', summary: 'S', topRisks: [{ findingId: 'a', title: 'a', why: 'w', fix: 'f' }], nextSteps: [], pentestPlan: [], byAgents: true }

it('the report follows the marks of the user', () => {
  const marked = f('a', { verdict: 'false_positive' })
  const after = updateReport(report, [marked, f('b', { severity: 'medium' })])
  expect(after).toMatchObject({ risk: 'medium', outdated: true })
  expect(after.topRisks.map((r) => r.findingId)).toEqual(['b'])
  expect(updateReport(report, [marked])).toMatchObject({ risk: 'none', topRisks: [] })
})
