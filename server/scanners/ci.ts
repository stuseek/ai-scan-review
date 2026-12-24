import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Finding, Rule } from '../types.js'
import { fingerprint, matchRules } from './files.js'

export const workflowRules: Rule[] = [
  { id: 'pull-request-target', title: 'Workflow runs on pull_request_target', severity: 'high', pattern: /^\s*pull_request_target\b/, fix: 'Use pull_request, or never check out and run PR code under this trigger.' },
  { id: 'script-injection', title: 'Untrusted event data used in a workflow step', severity: 'high', pattern: /\$\{\{\s*github\.event\.(issue|pull_request|comment|review|head_commit|discussion)\.[\w.]*(title|body|message|name|ref|label)/, fix: 'Pass the value through an env variable and quote it.' },
  { id: 'unpinned-action', title: 'Third-party action not pinned to a commit', severity: 'low', pattern: /uses:\s*(?!actions\/|\.\/|docker:)[\w.-]+\/[\w./-]+@(?![0-9a-f]{40}\b)/, fix: 'Pin the action to a full commit SHA.' },
  { id: 'write-all', title: 'Workflow token has write-all permissions', severity: 'medium', pattern: /permissions:\s*write-all/, fix: 'Grant only the permissions the job needs.' },
]

export const dockerRules: Rule[] = [
  { id: 'unpinned-image', title: 'Base image without a fixed version', severity: 'low', pattern: /^FROM\s+(?!scratch\b)[^\s:@]+(:latest)?(\s|$)/i, fix: 'Pin the image to a version tag or a digest.' },
  { id: 'curl-pipe-sh', title: 'Script downloaded and run in one step', severity: 'medium', pattern: /(curl|wget)[^|]*\|\s*(ba)?sh/, fix: 'Download the script, check its checksum, then run it.' },
]

export const rootUserRule: Rule = { id: 'root-user', title: 'Container runs as root', severity: 'medium', pattern: /^USER\s+(?!(root|0)\b)\S+/i, fix: 'Add a non-root USER instruction before CMD.' }

export async function scanCi(dir: string, files: string[]) {
  const workflows = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f))
  const dockerfiles = files.filter((f) => /(^|\/)Dockerfile[^/]*$/.test(f))
  const findings = [
    ...(await matchRules(dir, workflows, workflowRules, 'ci')),
    ...(await matchRules(dir, dockerfiles, dockerRules, 'ci')),
  ]

  // the last USER of the last stage counts, without one the container runs as root
  for (const file of dockerfiles) {
    const lastStage = (await readFile(join(dir, file), 'utf8')).split(/^FROM\s/im).at(-1)!
    if (rootUserRule.pattern.test(lastStage.match(/^USER\s.*/gim)?.at(-1) ?? '')) continue
    findings.push({
      id: fingerprint('ci', rootUserRule.id, file),
      category: 'ci',
      rule: rootUserRule.id,
      title: rootUserRule.title,
      severity: rootUserRule.severity,
      file,
      fix: rootUserRule.fix,
    } satisfies Finding)
  }
  return findings
}
