import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { previousScan, updateScan } from './db.js'
import { agentsEnabled } from './agents/claude.js'
import { reviewWithAgents } from './agents/review.js'
import { emit } from './events.js'
import { downloadRepo } from './github.js'
import { basicReport, rank } from './report.js'
import { carryOver } from './rescan.js'
import { scanCi } from './scanners/ci.js'
import { scanCode } from './scanners/code.js'
import { scanDependencies } from './scanners/deps.js'
import { listFiles } from './scanners/files.js'
import { scanSecrets } from './scanners/secrets.js'
import type { Finding, ScanSettings, ScanStats } from './types.js'

const running = new Map<string, { stop: boolean }>()

// The review ends after the current iteration, then the report is written.
export function stopScan(id: string) {
  const scan = running.get(id)
  if (scan) scan.stop = true
}

export const statsOf = (findings: Finding[], fixed: Finding[]): ScanStats => ({
  open: rank(findings).length,
  new: rank(findings).filter((f) => !f.known).length,
  fixed: fixed.length,
})

export async function runScan(id: string, repoUrl: string, settings: ScanSettings) {
  const state = { stop: false }
  running.set(id, state)
  const previous = previousScan(repoUrl)
  const withAgents = agentsEnabled // a key added during the scan is for the next one
  let dir = ''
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
    dir = await mkdtemp(join(tmpdir(), 'scan-'))
    await downloadRepo(repoUrl, dir)
    const files = await listFiles(dir)
    if (!files.length) throw new Error('No files to scan in this repository')

    status('scanning', `Running the scanners on ${files.length} files`)
    const results = await Promise.all([
      timed('dependencies', scanDependencies(dir)),
      timed('secrets', scanSecrets(dir, files)),
      timed('code', scanCode(dir, files)),
      timed('ci', scanCi(dir, files)),
    ])
    let findings = results.flat()
    let fixed: Finding[] = []
    if (previous) {
      ;({ findings, fixed } = await carryOver(previous.findings, findings, dir, files))
      emit(id, 'pipeline', 'carried_over', { scan: previous.number, known: findings.filter((f) => f.known).length, new: findings.filter((f) => !f.known).length, fixed: fixed.length })
    }
    updateScan(id, { findings, fixed })

    let report = basicReport(findings)
    if (withAgents) {
      status('reviewing', 'Agents are reviewing the findings')
      try {
        report = await reviewWithAgents({ scanId: id, repoUrl, dir, files, findings, settings, stopped: () => state.stop })
      } catch (err) {
        // the lead stopped: build the report from whatever verdicts the specialists already gave
        const message = err instanceof Error ? err.message : String(err)
        emit(id, 'pipeline', 'agents_failed', { message })
        report = basicReport(findings)
        report.summary = `The AI review did not finish: ${message}. The list below has all findings, with the verdicts agents gave before that. ${report.summary}`
      }
    }
    updateScan(id, { status: 'done', findings, report, stats: statsOf(findings, fixed), finishedAt: new Date().toISOString() })
    emit(id, 'pipeline', 'done', { risk: report.risk, findings: findings.length })
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    updateScan(id, { status: 'failed', error: message, finishedAt: new Date().toISOString() })
    emit(id, 'pipeline', 'failed', { message })
  } finally {
    running.delete(id)
    if (dir) await rm(dir, { recursive: true, force: true })
  }
}
