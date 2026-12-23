import { existsSync, readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { db } from './db.js'

export const DEMO_FILE = 'demo/scan.json.gz'
export const DEMO_TABLES = { scans: 'id', events: 'scan_id', agent_runs: 'scan_id', fixes: 'scan_id' }

// A new database gets one recorded scan, so there is something to look at without an API key.
// It was made by this app and saved with "npm run demo:save".
export function loadDemo() {
  if (!existsSync(DEMO_FILE) || db.prepare('SELECT 1 FROM scans').get()) return
  const tables: Record<string, Record<string, unknown>[]> = JSON.parse(gunzipSync(readFileSync(DEMO_FILE)).toString())
  db.transaction(() => {
    for (const [table, rows] of Object.entries(tables)) {
      for (const row of rows) {
        const columns = Object.keys(row)
        db.prepare(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((c) => '@' + c).join(', ')})`).run(row)
      }
    }
  })()
}
