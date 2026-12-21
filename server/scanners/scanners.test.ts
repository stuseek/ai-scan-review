import { mkdir, mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { scanCi } from './ci.js'
import { scanCode } from './code.js'
import { listFiles } from './files.js'
import { maskSecrets, scanSecrets } from './secrets.js'

let dir: string
let files: string[]

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'test-repo-'))
  await mkdir(join(dir, '.github/workflows'), { recursive: true })
  await writeFile(join(dir, 'app.js'), [
    "exec('convert ' + req.query.file)",
    'User.find({ name: req.body.name })',
    "const awsKey = 'AKIAIOSFODNN7EXAMPLE'",
    "const greeting = 'hello'",
  ].join('\n'))
  await writeFile(join(dir, '.env'), 'DB_PASSWORD=hunter2hunter2')
  await writeFile(join(dir, '.env.example'), 'DB_PASSWORD=')
  await writeFile(join(dir, 'Dockerfile'), 'FROM node\nCMD ["node", "app.js"]')
  await writeFile(join(dir, '.github/workflows/ci.yml'), 'on:\n  pull_request_target:\njobs: {}')
  files = await listFiles(dir)
})

describe('scanners', () => {
  it('finds injection patterns in code', async () => {
    const rules = (await scanCode(dir, files)).map((f) => f.rule)
    expect(rules).toContain('command-injection')
    expect(rules).toContain('nosql-injection')
  })

  it('finds secrets and never keeps the full value', async () => {
    const findings = await scanSecrets(dir, files)
    const aws = findings.find((f) => f.rule === 'aws-access-key')!
    expect(aws.snippet).not.toContain('AKIAIOSFODNN7EXAMPLE')
    expect(aws.snippet).toContain('AKIA****')
    expect(findings.filter((f) => f.rule === 'env-file').map((f) => f.file)).toEqual(['.env'])
  })

  it('masks secrets in any text', () => {
    expect(maskSecrets('password = "supersecret123"')).toBe('password = "supe****"')
  })

  it('finds CI and Docker problems', async () => {
    const rules = (await scanCi(dir, files)).map((f) => f.rule)
    expect(rules).toEqual(expect.arrayContaining(['pull-request-target', 'unpinned-image', 'root-user']))
  })
})
