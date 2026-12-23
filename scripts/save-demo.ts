// Saves one scan with all its events and agent logs as the demo, and its results as a page to read on GitHub:
// DB_PATH=data/scans.db npm run demo:save -- <scan id>
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import { gzipSync } from 'node:zlib'
import { db, getScan } from '../server/db.js'
import { DEMO_FILE, DEMO_TABLES } from '../server/demo.js'
import { markdownReport } from './markdown-report.js'

const id = process.argv[2]
const data = Object.fromEntries(Object.entries(DEMO_TABLES).map(([table, key]) => [table, db.prepare(`SELECT * FROM ${table} WHERE ${key} = ?`).all(id) as any[]]))
if (!data.scans.length) throw new Error('No scan with this id')
data.scans[0].settings = JSON.stringify({ ...JSON.parse(data.scans[0].settings), demo: true })

mkdirSync(dirname(DEMO_FILE), { recursive: true })
writeFileSync(DEMO_FILE, gzipSync(JSON.stringify(data), { level: 9 }))
writeFileSync('demo/REPORT.md', markdownReport(getScan(id)!))
console.log(`Saved ${data.agent_runs.length} agent runs and ${data.events.length} events to ${DEMO_FILE}`)
