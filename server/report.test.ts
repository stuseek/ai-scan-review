import { expect, it } from 'vitest'
import { fillTopRisks } from './report.js'
import type { Finding } from './types.js'

const f = (id: string, more: Partial<Finding> = {}): Finding => ({ id, category: 'code', rule: 'r', title: id, severity: 'high', file: 'a.js', fix: 'f', verdict: 'confirmed', ...more })

it('the top risks follow the marks of the user, and are empty only when nothing is open', () => {
  const chosen = [{ findingId: 'a', title: 'a', why: 'w', fix: 'f' }]
  const marked = f('a', { verdict: 'false_positive' })
  expect(fillTopRisks(chosen, [marked, f('b')]).map((r) => r.findingId)).toEqual(['b'])
  expect(fillTopRisks(chosen, [f('b'), f('a')]).map((r) => r.findingId)).toEqual(['a', 'b'])
  expect(fillTopRisks(chosen, [marked, f('c', { verdict: undefined })]).map((r) => r.findingId)).toEqual(['c'])
  expect(fillTopRisks(chosen, [marked])).toEqual([])
})
