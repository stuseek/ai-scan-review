import { createTwoFilesPatch } from 'diff'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { z } from 'zod'
import { AGENT_MODEL, agentsEnabled } from './agents/claude.js'
import { runAgent, type Tool } from './agents/loop.js'
import { FIXER, FIXER_PROMPT, VERIFIER, VERIFIER_PROMPT } from './agents/roster.js'
import { repoTools } from './agents/tools.js'
import { getFix, saveFix, updateFinding, type Scan } from './db.js'
import { downloadRepo, github, repoPath } from './github.js'
import { readPackages, scanDependencies } from './scanners/deps.js'
import { isBreaking, overridePackage, updateLock } from './override.js'
import { listFiles } from './scanners/files.js'
import { maskSecrets } from './scanners/secrets.js'
import { fixAccepted, type Check, type Finding } from './types.js'

const submitFix = z.strictObject({ summary: z.string().describe('What you changed and why it fixes the problem, 1-3 sentences for the pull request') })
const submitCheck = z.strictObject({
  verdict: z.enum(['fixed', 'present', 'unsure']),
  reason: z.string().describe('What in the code shows it, with file and line, 1-3 sentences'),
  breaksCode: z.boolean().describe('true only if the proposed fix breaks the program'),
})

const ATTEMPTS = 2

async function withRepo<T>(repoUrl: string, work: (dir: string, commit: string) => Promise<T>) {
  const dir = await mkdtemp(join(tmpdir(), 'fix-'))
  try {
    const { sha } = (await (await github(repoPath(repoUrl) + '/commits/HEAD')).json()) as { sha: string }
    await downloadRepo(repoUrl, dir, sha)
    return await work(dir, sha)
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

async function runOn(scan: Scan, f: Finding, dir: string, files: string[], agent: typeof FIXER, system: string, finish: Tool, extra = '') {
  if (!agentsEnabled) throw new Error('This needs the agents. Add an Anthropic API key on the start page.')
  const tools = repoTools(dir, files)
  return runAgent({
    scanId: scan.id,
    label: `${agent.id} ${f.id}`,
    agent: agent.id,
    model: AGENT_MODEL,
    system,
    prompt: [
      `${f.title}, ${f.file}${f.line ? ':' + f.line : ''}`,
      f.snippet && 'Code: ' + f.snippet,
      f.details && 'Details: ' + f.details,
      f.reason && 'Why it is a problem: ' + f.reason,
      'Suggested fix: ' + f.fix,
      ...scan.findings.filter((d) => d.duplicateOf === f.id).map((d) => `Also part of this finding: ${d.title}, ${d.file}${d.line ? ':' + d.line : ''}`),
      extra,
    ].filter(Boolean).join('\n'),
    tools: agent.tools.map((name) => tools[name as keyof typeof tools] as Tool),
    finish,
  })
}

// Packages are checked against OSV.dev, code is checked by an agent.
async function check(scan: Scan, f: Finding, dir: string, files: string[], diff = ''): Promise<Check> {
  if (f.package) {
    // a nested package can be there in several versions, each one is its own finding
    const { name, version, direct } = f.package
    const vulnerable = (await scanDependencies(dir)).filter((d) => d.package!.name === name)
    // the fix brought another vulnerable version, one that the scan did not see
    const isNew = (d: Finding) => !!diff && !scan.findings.some((s) => s.id === d.id)
    const found = vulnerable.find((d) => (direct ? d.package!.direct : d.package!.version === version || isNew(d)))
    if (found) return { verdict: 'present', reason: `${found.title}. ${found.fix}` }
    if (direct && (await readPackages(dir)).unclear.includes(name)) return { verdict: 'unsure', reason: `package.json does not say which version of ${name} is installed. Use an exact version.` }
    const others = vulnerable.map((d) => d.package!.version).join(', ')
    return { verdict: 'fixed', reason: `${name}@${version} is not used any more.${others && ` Other versions with known vulnerabilities are: ${others}.`}` }
  }
  const finish: Tool = { name: 'submit_check', description: 'Submit the answer.', schema: submitCheck, run: () => 'Saved.' }
  return (await runOn(scan, f, dir, files, VERIFIER, VERIFIER_PROMPT, finish, diff && 'Proposed fix, already applied:\n' + diff)) as Check
}

// Checks the finding against the newest code in the repository.
export function revalidate(scan: Scan, f: Finding) {
  return withRepo(scan.repoUrl, async (dir) => {
    const result = await check(scan, f, dir, await listFiles(dir))
    updateFinding(scan.id, f.id, { recheck: { ...result, at: new Date().toISOString() } })
  })
}

// Parses changed JS and JSON files (without running them), so a fix never has a syntax error.
async function checkSyntax(dir: string, paths: string[]) {
  for (const path of paths) {
    if (path.endsWith('.json')) JSON.parse(await readFile(join(dir, path), 'utf8'))
    if (/\.[cm]?js$/.test(path)) {
      await promisify(execFile)(process.execPath, ['--check', join(dir, path)]).catch((err) => {
        throw new Error(`Syntax error in ${path}:\n${err.stderr.replaceAll(dir + '/', '').slice(0, 500)}`)
      })
    }
  }
}

// A package that comes in through another one: no agent is needed, npm does the work.
async function fixNested(scan: Scan, f: Finding, dir: string, baseCommit: string) {
  const { name, version, fixedIn } = f.package!
  if (!fixedIn) throw new Error(`No fixed version of ${name} is published`)
  const read = (path: string) => readFile(join(dir, path), 'utf8')
  const before = await read('package.json')
  await overridePackage(dir, name, version, fixedIn)
  const after = await read('package.json')

  const diff = createTwoFilesPatch('a/package.json', 'b/package.json', before, after).replace(/^=+\n/, '')

  const result = await check(scan, f, dir, [], diff)
  if (result.verdict !== 'fixed') throw new Error(`An override does not help here. ${result.reason}`)
  const breaksCode = isBreaking(version, fixedIn)
  if (breaksCode) result.reason += ` ${fixedIn} is a big step from ${version}: the package that uses ${name} was not made for it, so test it well.`
  saveFix(scan.id, f.id, { baseCommit, files: [{ path: 'package.json', content: after }, { path: 'package-lock.json', content: await read('package-lock.json') }] })
  updateFinding(scan.id, f.id, {
    package: f.package,
    patch: {
      summary: `Sets ${name} to ${fixedIn} or later with "overrides" in package.json, also for the packages that ask for the old version. package-lock.json is updated too.`,
      diff,
      check: { ...result, breaksCode },
    },
  })
}

// Changes the code in a temporary copy, checks the result, and saves the diff. Nothing is sent to GitHub.
// When the check finds something wrong, the Fixer gets one more attempt with that feedback.
export function createFix(scan: Scan, f: Finding) {
  return withRepo(scan.repoUrl, async (dir, baseCommit) => {
    if (f.package) {
      const now = (await scanDependencies(dir)).find((d) => d.id === f.id)
      if (!now) throw new Error(`${f.package.name}@${f.package.version} is not in the newest code any more`)
      if (!now.package!.direct) return fixNested(scan, { ...f, package: now.package }, dir, baseCommit)
    }
    const all = await listFiles(dir)
    const files = all.filter((path) => path !== 'package-lock.json') // npm changes this one, not the agent
    const hasLock = !!f.package && files.length < all.length
    const before = new Map(await Promise.all(files.map(async (path) => [path, await readFile(join(dir, path), 'utf8')] as const)))
    const changes = async () => {
      const changed: { path: string; content: string }[] = []
      for (const [path, old] of before) {
        const content = await readFile(join(dir, path), 'utf8')
        if (content !== old) changed.push({ path, content })
      }
      return changed
    }
    const finish: Tool = {
      name: 'submit_fix',
      description: 'Submit the finished change. Fails if a changed file has a syntax error, or npm cannot install the new version.',
      schema: submitFix,
      run: async () => {
        await checkSyntax(dir, (await changes()).map((c) => c.path))
        if (hasLock) await updateLock(dir)
        return 'Saved.'
      },
    }

    let feedback = ''
    for (let attempt = 1; ; attempt++) {
      const { summary } = (await runOn(scan, f, dir, files, FIXER, FIXER_PROMPT, finish, feedback)) as z.infer<typeof submitFix>
      const changed = await changes()
      if (!changed.length) throw new Error('The agent made no change: ' + summary)
      const diff = changed.map((c) => createTwoFilesPatch('a/' + c.path, 'b/' + c.path, before.get(c.path)!, c.content).replace(/^=+\n/, '')).join('')

      const result = await check(scan, f, dir, files, maskSecrets(diff))
      if ((result.verdict !== 'fixed' || result.breaksCode) && attempt < ATTEMPTS) {
        feedback = `Your first change is already in the files, but the check found a problem. ${result.reason}\nThe summary must describe the whole change, not only this step.\nYour change so far:\n${maskSecrets(diff)}`
        continue
      }
      if (f.package) {
        const { name, version } = f.package
        const now = (await readPackages(dir)).packages.find((p) => p.name === name && p.direct)
        if (now && isBreaking(version, now.version)) {
          result.breaksCode = true
          result.reason += ` ${now.version} is a big step from ${version}: read its changelog and test every place that uses ${name}.`
        }
      }
      if (hasLock) changed.push({ path: 'package-lock.json', content: await readFile(join(dir, 'package-lock.json'), 'utf8') })
      saveFix(scan.id, f.id, { baseCommit, files: changed })
      updateFinding(scan.id, f.id, { patch: { summary, diff: maskSecrets(diff), check: result } })
      return
    }
  })
}

// Opens a pull request with the saved fix. Runs only when the user presses the button.
export async function openPullRequest(scan: Scan, f: Finding) {
  const fix = getFix(scan.id, f.id)
  if (!fix || !f.patch) throw new Error('Create a fix first')
  if (f.patch.prUrl) throw new Error('The pull request is already open')
  if (!fixAccepted(f)) throw new Error('This fix did not pass its check. Create a new one')
  if (!process.env.GITHUB_TOKEN) throw new Error('Add GITHUB_TOKEN to .env to open pull requests')

  const repo = repoPath(scan.repoUrl)
  const call = async (path: string, body?: unknown): Promise<any> => (await github(repo + path, body)).json()
  const { default_branch, permissions } = await call('')
  if (!permissions?.push) throw new Error('Your GitHub token cannot write to this repository')

  const title = `Fix: ${f.title}`
  const branch = `ai-scan-review/fix-${f.id}-${Date.now()}`
  const tree = await call('/git/trees', {
    base_tree: fix.baseCommit,
    tree: fix.files.map((file) => ({ path: file.path, mode: '100644', type: 'blob', content: file.content })),
  })
  const commit = await call('/git/commits', { message: title, tree: tree.sha, parents: [fix.baseCommit] })
  await call('/git/refs', { ref: 'refs/heads/' + branch, sha: commit.sha })
  const pr = await call('/pulls', {
    title,
    head: branch,
    base: default_branch,
    body: [
      `**${f.severity}** in ${f.file}${f.line ? ':' + f.line : ''}`,
      f.patch.summary,
      `Check after the fix: **${f.patch.check.verdict}**. ${f.patch.check.reason}`,
      f.patch.check.breaksCode && '**This change may break the code, see above.**',
      f.category === 'secret' && 'The old value stays in the git history, so rotate it.',
      'Written by an AI agent. The tests were not run: review and test before merging.',
    ].filter(Boolean).join('\n\n'),
  })
  updateFinding(scan.id, f.id, { patch: { ...f.patch, prUrl: pr.html_url } })
}
