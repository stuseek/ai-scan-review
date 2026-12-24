import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

// Sets the version of a package that comes in through another one, with "overrides" in package.json,
// and lets npm update the lock file. Nothing is installed and no package script runs.
export async function overridePackage(dir: string, name: string, oldVersion: string, newVersion: string) {
  const text = await readFile(join(dir, 'package.json'), 'utf8')
  const pkg = JSON.parse(text)
  const lock = JSON.parse(await readFile(join(dir, 'package-lock.json'), 'utf8'))
  if (!lock.packages) throw new Error('package-lock.json is too old for this. Run npm install with a newer npm first.')

  pkg.overrides = { ...pkg.overrides, [`${name}@${oldVersion}`]: '^' + newVersion }
  const indent = text.match(/^[ \t]+/m)?.[0] ?? '  '
  const packageJson = JSON.stringify(pkg, null, indent) + (text.endsWith('\n') ? '\n' : '')

  // npm keeps a version that is already in the lock file, so remove the old one
  for (const [path, p] of Object.entries<any>(lock.packages)) {
    if (path.endsWith('node_modules/' + name) && p.version === oldVersion) delete lock.packages[path]
  }

  await writeFile(join(dir, 'package-lock.json'), await npmLock(packageJson, JSON.stringify(lock)))
  await writeFile(join(dir, 'package.json'), packageJson)
}

// Updates package-lock.json after a change in package.json.
export async function updateLock(dir: string) {
  const read = (name: string) => readFile(join(dir, name), 'utf8')
  await writeFile(join(dir, 'package-lock.json'), await npmLock(await read('package.json'), await read('package-lock.json')))
}

async function npmLock(packageJson: string, lock: string) {
  if (JSON.parse(packageJson).workspaces) throw new Error('Lock files with workspaces are not supported')
  // an empty folder and a clean environment: npm must not read .npmrc of the repository, or see our keys
  const work = await mkdtemp(join(tmpdir(), 'npm-'))
  try {
    await writeFile(join(work, 'package.json'), packageJson)
    await writeFile(join(work, 'package-lock.json'), lock)
    const args = ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund', '--registry=https://registry.npmjs.org']
    await promisify(execFile)('npm', args, { cwd: work, env: { PATH: process.env.PATH, HOME: work }, timeout: 120_000 }).catch((err) => {
      throw new Error('npm could not update the lock file: ' + String(err.stderr || err.message).slice(0, 500))
    })
    return await readFile(join(work, 'package-lock.json'), 'utf8')
  } finally {
    await rm(work, { recursive: true, force: true })
  }
}

// 1.2.3 -> 2.0.0 and 0.4.1 -> 0.5.0 can change how a package works.
export function isBreaking(from: string, to: string) {
  const [a, b] = [from.split('.'), to.split('.')]
  return a[0] !== b[0] || (a[0] === '0' && a[1] !== b[1])
}
