import { expect, it } from 'vitest'
import { getRunLog, listRuns, listScans } from './db.js'
import { loadDemo } from './demo.js'

it('fills an empty database with the recorded scan, once', () => {
  loadDemo()
  loadDemo()
  const scans = listScans()
  expect(scans).toHaveLength(1)
  expect(scans[0]).toMatchObject({ status: 'done', settings: { demo: true } })
  const runs = listRuns(scans[0].id) as { id: number }[]
  expect(getRunLog(runs[0].id)!.transcript.length).toBeGreaterThan(0)
})
