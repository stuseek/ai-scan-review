import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { updateScan } from './db.js'
import { agentsEnabled } from './agents/claude.js'
import { reviewWithAgents } from './agents/lead.js'
import { emit } from './events.js'
import { downloadRepo } from './github.js'
import { basicReport } from './report.js'
import { scanCi } from './scanners/ci.js'
import { scanCode } from './scanners/code.js'
import { scanDependencies } from './scanners/deps.js'
import { listFiles } from './scanners/files.js'
import { scanSecrets } from './scanners/secrets.js'
import type { Finding } from './types.js'

export async function runScan(id: string, repoUrl: string) {
  const dir = await mkdtemp(join(tmpdir(), 'scan-'))
  const status = (status: string, message: string) => {
    updateScan(id, { status })
    emit(id, 'pipeline', 'status', { status, message })
  }
  const timed = async (name: string, scanner: Promise<Finding[]>) => {
    const started = Date.now()
    const findings = await scanner
    emit(id, 'pipeline', 'scanner', { name, findings: findings.length, ms: Date.now() - started })
    return findings
  }

  try {
    status('downloading', `Downloading ${repoUrl}`)
    await downloadRepo(repoUrl, dir)
    const files = await listFiles(dir)

    status('scanning', `Running the scanners on ${files.length} files`)
    const results = await Promise.all([
      timed('dependencies', scanDependencies(dir)),
      timed('secrets', scanSecrets(dir, files)),
      timed('code', scanCode(dir, files)),
      timed('ci', scanCi(dir, files)),
    ])
    const findings = results.flat()
    updateScan(id, { findings })

    let report = basicReport(findings)
    if (agentsEnabled) {
      status('reviewing', 'Agents are reviewing the findings')
      try {
        report = await reviewWithAgents(id, repoUrl, dir, files, findings)
      } catch (err) {
        // the lead stopped: build the report from whatever verdicts the specialists already gave
        const message = err instanceof Error ? err.message : String(err)
        emit(id, 'pipeline', 'agents_failed', { message })
        report = basicReport(findings)
        report.summary = `The lead agent stopped: ${message}. This report uses the specialists' verdicts without the lead's summary. ${report.summary}`
      }
    }
    updateScan(id, { status: 'done', findings, report, finishedAt: new Date().toISOString() })
    emit(id, 'pipeline', 'done', { risk: report.risk, findings: findings.length })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    updateScan(id, { status: 'failed', error: message, finishedAt: new Date().toISOString() })
    emit(id, 'pipeline', 'failed', { message })
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
