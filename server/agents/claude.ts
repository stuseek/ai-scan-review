import Anthropic from '@anthropic-ai/sdk'
import type { BetaUsage } from '@anthropic-ai/sdk/resources/beta/messages/messages'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

export const LEAD_MODEL = process.env.LEAD_MODEL ?? 'claude-haiku-5-5'
export const AGENT_MODEL = process.env.AGENT_MODEL ?? 'claude-haiku-5-5'

// Agents run only when there are Claude credentials: an API key, a token, or an "ant auth login" profile.
export let agentsEnabled = Boolean(
  process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN || existsSync(join(homedir(), '.config/anthropic')),
)

let client: Anthropic | undefined
export const claude = () => (client ??= new Anthropic())

// A key from the start page. It stays in memory only, so it is gone after a restart.
export async function useKey(apiKey: string) {
  const withKey = new Anthropic({ apiKey })
  await withKey.models.list({ limit: 1 }).catch((err) => {
    throw new Error(err.status === 401 ? 'Anthropic does not accept this key' : 'Could not check the key: ' + err.message)
  })
  client = withKey
  agentsEnabled = true
}

// USD per million tokens: input, output, cache read, cache write. An estimate for the UI, not billing.
const PRICES: Record<string, number[]> = {
  'claude-opus-5-5': [4, 20, 0.2, 5],
  'claude-sonnet-5-5': [2, 10, 0.1, 2.5],
  'claude-haiku-5-5': [0.1, 0.5, 0.01, 0.125],
  'claude-opus-4-8': [5, 25, 0.5, 6.25], // fallback model for declined requests
}

export function cost(model: string, usage: BetaUsage) {
  const [input, output, cacheRead, cacheWrite] = PRICES[model] ?? PRICES['claude-opus-5-5']
  const prompt = usage.input_tokens + (usage.cache_read_input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0)
  const k = model === 'claude-haiku-5-5' && prompt > 100_000 ? 5 : 1 // Haiku 5.5 costs 5x for prompts over 100K tokens
  return (
    k *
    (usage.input_tokens * input +
      usage.output_tokens * output +
      (usage.cache_read_input_tokens ?? 0) * cacheRead +
      (usage.cache_creation_input_tokens ?? 0) * cacheWrite) /
    1e6
  )
}
