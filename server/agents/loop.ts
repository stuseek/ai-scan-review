import type { BetaMessageParam, BetaTool, BetaToolResultBlockParam } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { z } from 'zod'
import { saveRun, startRun } from '../db.js'
import { emit } from '../events.js'
import { claude, cost } from './claude.js'

export type Tool = {
  name: string
  description: string
  schema: z.ZodObject
  run: (input: any) => string | Promise<string>
}

export const MAX_STEPS = 20

// When a conversation grows over this many tokens, the API drops the oldest tool results (file contents, search hits).
// The agent keeps its own thoughts and can read a file again. The saved log keeps everything.
export const CONTEXT_LIMIT = 30_000

function toApiTool(tool: Tool): BetaTool {
  const { $schema, ...schema } = z.toJSONSchema(tool.schema) as Record<string, unknown>
  return { name: tool.name, description: tool.description, input_schema: schema as BetaTool['input_schema'], strict: true }
}

// One agent = one conversation with Claude in a loop:
// Claude answers -> we run the tools it asked for -> send the results back -> repeat,
// until it calls the finish tool. Every step is pushed to the UI and the full transcript is saved.
export async function runAgent(opts: {
  scanId: string
  label: string // name in the UI, e.g. "injection" or "injection #2"
  agent: string
  model: string
  system: string
  prompt: string
  tools: Tool[]
  finish: Tool // calling this tool ends the run, its input is the result
}) {
  const { scanId, label, finish } = opts
  const tools = [...opts.tools, finish]
  const apiTools = tools.map(toApiTool)
  let cleared = 0
  const hasFallback = !opts.model.startsWith('claude-haiku')
  const messages: BetaMessageParam[] = [{ role: 'user', content: opts.prompt }]
  const runId = startRun(scanId, label, opts.agent, opts.model, opts.system, opts.prompt)
  const usage = { inputTokens: 0, outputTokens: 0, cost: 0 }
  const save = (status: string, result?: unknown) => saveRun(runId, { status, transcript: messages, result, ...usage })

  emit(scanId, label, 'started', { runId, agent: opts.agent, model: opts.model, task: opts.prompt.split('\n')[0] })

  try {
    for (let step = 1; step <= MAX_STEPS; step++) {
      const res = await claude().beta.messages.create({
        model: opts.model,
        max_tokens: 16000,
        system: opts.system,
        messages,
        tools: apiTools,
        thinking: { type: 'adaptive', display: 'summarized' },
        output_config: { effort: 'medium' },
        cache_control: { type: 'ephemeral' },
        context_management: {
          edits: [{
            type: 'clear_tool_uses_20250919',
            trigger: { type: 'input_tokens', value: CONTEXT_LIMIT },
            keep: { type: 'tool_uses', value: 4 },
            clear_at_least: { type: 'input_tokens', value: 5_000 },
          }],
        },
        // If Claude declines (security topics can trigger this), another model continues. Haiku has no server-side fallback.
        betas: ['context-management-2025-06-27', ...(hasFallback ? ['server-side-fallback-2026-07-01'] : [])],
        ...(hasFallback && { fallbacks: 'default' as const }),
      })
      messages.push({ role: 'assistant', content: res.content })
      const context = res.usage.input_tokens + (res.usage.cache_read_input_tokens ?? 0) + (res.usage.cache_creation_input_tokens ?? 0)
      usage.inputTokens += context
      usage.outputTokens += res.usage.output_tokens
      usage.cost += cost(res.model, res.usage)
      emit(scanId, label, 'usage', { step, model: res.model, context, ...usage })
      for (const e of res.context_management?.applied_edits ?? []) {
        // the API reports the total on every step, show it only when more was dropped
        if (e.type !== 'clear_tool_uses_20250919' || e.cleared_tool_uses <= cleared) continue
        cleared = e.cleared_tool_uses
        emit(scanId, label, 'context_cleared', { results: e.cleared_tool_uses, tokens: e.cleared_input_tokens })
      }

      for (const block of res.content) {
        if (block.type === 'thinking' && block.thinking) emit(scanId, label, 'thought', { text: block.thinking })
        if (block.type === 'text' && block.text.trim()) emit(scanId, label, 'message', { text: block.text })
        if (block.type === 'fallback') emit(scanId, label, 'fallback', { from: block.from.model, to: block.to.model })
      }
      if (res.stop_reason === 'refusal') throw new Error(`Claude declined this step (${res.stop_details?.category ?? 'no category'})`)

      // one after another, the finish tool last: two edits of one file must not overwrite each other
      const isFinish = (call: { name: string }) => Number(call.name === finish.name)
      const calls = res.content.filter((b) => b.type === 'tool_use').sort((a, b) => isFinish(a) - isFinish(b))
      if (!calls.length) {
        messages.push({ role: 'user', content: `Continue. When you are done, call ${finish.name}.` })
        save('running')
        continue
      }

      let result: unknown
      const results: BetaToolResultBlockParam[] = []
      for (const call of calls) {
        emit(scanId, label, 'tool_call', { callId: call.id, tool: call.name, input: call.input })
        const tool = tools.find((t) => t.name === call.name)!
        let output: string
        let isError = false
        try {
          if (tool === finish && results.some((r) => r.is_error)) throw new Error('A tool call before this one failed, look at it first')
          const input = tool.schema.parse(call.input)
          output = await tool.run(input)
          if (tool === finish) result = input // the finish tool can throw to refuse the result, then the agent goes on
        } catch (err) {
          output = 'Error: ' + (err instanceof Error ? err.message : String(err))
          isError = true
        }
        emit(scanId, label, 'tool_result', { callId: call.id, tool: call.name, output: output.slice(0, 2000), isError })
        results.push({ type: 'tool_result', tool_use_id: call.id, content: output, is_error: isError })
      }
      messages.push({ role: 'user', content: results })

      if (result !== undefined) {
        save('done', result)
        emit(scanId, label, 'finished', { runId, ...usage })
        return result
      }
      save('running')
    }
    throw new Error(`Stopped after ${MAX_STEPS} steps without a result`)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    save('failed', { error: message })
    emit(scanId, label, 'failed', { runId, message })
    throw err
  }
}
