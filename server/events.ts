import { EventEmitter } from 'node:events'
import { addEvent } from './db.js'

// Every step of a scan is saved first, then pushed to the open SSE connections.
export const bus = new EventEmitter().setMaxListeners(0)

export function emit(scanId: string, agent: string, type: string, data: Record<string, unknown> = {}) {
  const event = addEvent(scanId, agent, type, data)
  bus.emit(scanId, event)
  return event
}
