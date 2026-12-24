import { expect, it } from 'vitest'
import { createScan, failInterrupted, getEvents, getScan, listRuns, startRun } from './db.js'

it('after a restart no scan and no agent is left running', () => {
  const id = createScan('https://github.com/me/app', { rounds: 1 })
  startRun(id, 'lead', 'lead', 'm', 's', 'p')
  failInterrupted()
  expect(getScan(id)).toMatchObject({ status: 'failed', finishedAt: expect.any(String) })
  expect(listRuns(id)).toMatchObject([{ status: 'failed' }])
  expect(getEvents(id).map((e) => [e.agent, e.type])).toEqual([['lead', 'failed'], ['pipeline', 'failed']])
})
