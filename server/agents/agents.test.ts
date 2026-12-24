import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { getEvents, getRunLog, listRuns } from '../db.js'
import { runAgent } from './loop.js'
import { repoTools } from './tools.js'

// Claude is replaced by a script: first it reads a file, then it submits a result.
const create = vi.fn()
vi.mock('./claude.js', () => ({ claude: () => ({ beta: { messages: { create } } }), cost: () => 0.01 }))

const usage = { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
const reply = (content: unknown[], stop_reason = 'tool_use') => ({ model: 'claude-opus-5-5', content, stop_reason, usage })

async function makeRepo() {
  const dir = await mkdtemp(join(tmpdir(), 'agent-repo-'))
  await writeFile(join(dir, 'server.js'), "app.get('/users/:id', handler)\nconst password = 'supersecret123'")
  return dir
}

describe('repo tools', () => {
  it('cannot read outside the repository', async () => {
    const tools = repoTools(await makeRepo(), ['server.js'])
    await expect(tools.read_file.run({ path: '../../etc/passwd', from_line: 1, to_line: 5 })).rejects.toThrow('outside the repository')
  })

  it('masks secrets in what the model reads', async () => {
    const tools = repoTools(await makeRepo(), ['server.js'])
    const out = await tools.read_file.run({ path: 'server.js', from_line: 1, to_line: 10 })
    expect(out).toContain("'supe****'")
    expect(out).not.toContain('supersecret123')
  })

  it('lists routes', async () => {
    const tools = repoTools(await makeRepo(), ['server.js'])
    expect(await tools.list_routes.run({})).toContain('GET /users/:id  (server.js:1)')
  })
})

describe('agent loop', () => {
  it('runs tools until the finish tool, and saves the full log', async () => {
    const dir = await makeRepo()
    const tools = repoTools(dir, ['server.js'])
    create
      .mockResolvedValueOnce(reply([
        { type: 'thinking', thinking: 'Let me look at the server file.', signature: 'x' },
        { type: 'tool_use', id: 't1', name: 'read_file', input: { path: 'server.js', from_line: 1, to_line: 2 } },
      ]))
      .mockResolvedValueOnce(reply([{ type: 'tool_use', id: 't2', name: 'done', input: { answer: 'one route' } }]))

    const result = await runAgent({
      scanId: 'scan-1', label: 'test', agent: 'test', model: 'claude-opus-5-5',
      system: 'system', prompt: 'Find routes', tools: [tools.read_file],
      finish: { name: 'done', description: 'Finish', schema: z.strictObject({ answer: z.string() }), run: () => 'Saved.' },
    })

    expect(result).toEqual({ answer: 'one route' })
    expect(create).toHaveBeenCalledTimes(2)
    expect(getEvents('scan-1').map((e) => e.type)).toEqual([
      'started', 'usage', 'thought', 'tool_call', 'tool_result', 'usage', 'tool_call', 'tool_result', 'finished',
    ])
    const [run] = listRuns('scan-1') as { id: number; status: string }[]
    expect(run.status).toBe('done')
    const log = getRunLog(run.id)!
    expect(log.transcript).toHaveLength(5) // task, read_file call, its result, finish call, its result
    expect(log.result).toEqual({ answer: 'one route' })
  })

  it('sends tool errors back to the model instead of crashing', async () => {
    const tools = repoTools(await makeRepo(), ['server.js'])
    create
      .mockResolvedValueOnce(reply([{ type: 'tool_use', id: 't1', name: 'read_file', input: { path: '../secret', from_line: 1, to_line: 2 } }]))
      .mockResolvedValueOnce(reply([{ type: 'tool_use', id: 't2', name: 'done', input: { answer: 'ok' } }]))

    await runAgent({
      scanId: 'scan-2', label: 'test', agent: 'test', model: 'claude-opus-5-5',
      system: 'system', prompt: 'Try', tools: [tools.read_file],
      finish: { name: 'done', description: 'Finish', schema: z.strictObject({ answer: z.string() }), run: () => 'Saved.' },
    })
    const toolResult = getEvents('scan-2').find((e) => e.type === 'tool_result')!
    expect(toolResult.data).toMatchObject({ isError: true, output: 'Error: Path is outside the repository' })
  })

  it('keeps both edits of one file from the same answer, and finishes after them', async () => {
    const dir = await makeRepo()
    const { replace_lines, read } = repoTools(dir, ['server.js'])
    const change = (line: number, old_text: string, new_text: string) => ({ type: 'tool_use', id: 't' + line, name: 'replace_lines', input: { path: 'server.js', from_line: line, to_line: line, old_text, new_text } })
    create.mockResolvedValueOnce(reply([
      { type: 'tool_use', id: 't0', name: 'done', input: {} },
      change(1, "app.get('/users/:id', handler)", 'first'),
      change(2, "const password = 'supe****'", 'second'),
    ]))
    let atFinish = ''
    await runAgent({
      scanId: 'scan-4', label: 'test', agent: 'test', model: 'claude-opus-5-5', system: 'system', prompt: 'Fix', tools: [replace_lines],
      finish: { name: 'done', description: 'Finish', schema: z.strictObject({}), run: async () => { atFinish = await read('server.js'); return 'Saved.' } },
    })
    expect(atFinish).toBe('first\nsecond')
  })

  it('goes on when the finish tool refuses the result', async () => {
    create
      .mockResolvedValueOnce(reply([{ type: 'tool_use', id: 't1', name: 'done', input: { answer: 'bad' } }]))
      .mockResolvedValueOnce(reply([{ type: 'tool_use', id: 't2', name: 'done', input: { answer: 'good' } }]))
    const result = await runAgent({
      scanId: 'scan-3', label: 'test', agent: 'test', model: 'claude-opus-5-5', system: 'system', prompt: 'Try', tools: [],
      finish: {
        name: 'done', description: 'Finish', schema: z.strictObject({ answer: z.string() }),
        run: ({ answer }) => { if (answer === 'bad') throw new Error('Syntax error'); return 'Saved.' },
      },
    })
    expect(result).toEqual({ answer: 'good' })
  })
})
