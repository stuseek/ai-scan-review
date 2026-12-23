import { AGENT_MODEL, LEAD_MODEL, agentsEnabled } from './agents/claude.js'
import { CONTEXT_LIMIT, MAX_STEPS } from './agents/loop.js'
import { BRAINSTORM_ROUNDS, MAX_TASKS } from './agents/review.js'
import {
  BRAINSTORMER, BRAINSTORMER_PROMPT, FIXER, FIXER_PROMPT, LEAD, LEAD_PROMPT, PLANNER, PLANNER_PROMPT, SPECIALISTS, VALIDATOR, VALIDATOR_PROMPT, VERIFIER, VERIFIER_PROMPT, specialistPrompt,
} from './agents/roster.js'
import { MAX_LINES, repoTools } from './agents/tools.js'
import { agentStats } from './db.js'
import { COMPACT_OVER, KEEP_TASKS } from './agents/context.js'
import { MAX_FILE, MAX_TOTAL } from './github.js'
import { dockerRules, rootUserRule, workflowRules } from './scanners/ci.js'
import { codeRules } from './scanners/code.js'
import { secretRules } from './scanners/secrets.js'
import type { Rule } from './types.js'

// Everything the "How it works" page and the agent graph show comes from here,
// so a new agent, tool or rule in the code appears in the UI without frontend changes.
const rules = (scanner: string, list: Rule[]) =>
  list.map((r) => ({ scanner, id: r.id, title: r.title, severity: r.severity, fix: r.fix, pattern: r.pattern.source }))

type AgentDef = { id: string; name: string; goal: string; owasp?: string; tools: string[] }

const agent = (role: string, { id, name, goal, owasp = '', tools }: AgentDef, prompt: string, model = AGENT_MODEL) => ({ id, role, name, goal, owasp, tools, model, prompt })

export function meta() {
  const tools = Object.values(repoTools('.', []))
    .filter((t) => typeof t === 'object')
    .map((t) => ({ name: t.name, description: t.description }))

  return {
    agentsEnabled,
    canOpenPr: Boolean(process.env.GITHUB_TOKEN),
    models: { lead: LEAD_MODEL, agents: AGENT_MODEL },
    agents: [
      agent('lead', LEAD, LEAD_PROMPT, LEAD_MODEL),
      agent('brainstormer', BRAINSTORMER, BRAINSTORMER_PROMPT),
      ...SPECIALISTS.map((a) => agent('specialist', a, specialistPrompt(a))),
      agent('validator', VALIDATOR, VALIDATOR_PROMPT),
      agent('planner', PLANNER, PLANNER_PROMPT),
      agent('action', FIXER, FIXER_PROMPT),
      agent('action', VERIFIER, VERIFIER_PROMPT),
    ],
    agentStats: agentStats(),
    scanners: [
      { id: 'dependencies', name: 'OSV.dev packages', how: 'Reads package-lock.json (or package.json) and asks OSV.dev for known advisories of each package version.' },
      { id: 'secrets', name: 'Secret patterns', how: 'Regex rules for keys and tokens. Values are masked to the first 4 characters.' },
      { id: 'code', name: 'Code rules', how: 'Line rules for dangerous calls in JS/TS: injection, eval, weak crypto and more.' },
      { id: 'ci', name: 'CI & Docker rules', how: 'Rules for GitHub Actions workflows and Dockerfiles.' },
    ],
    tools,
    rules: [
      ...rules('secrets', secretRules),
      ...rules('code', codeRules),
      ...rules('ci', [...workflowRules, ...dockerRules, rootUserRule]),
    ],
    context: [
      { name: 'Fresh start', detail: 'Every agent run is a new conversation. Agents never see the messages of other agents.' },
      { name: 'Shared memory', detail: 'The scan keeps one memory: findings, verdicts, files already read, finished tasks. A specialist gets the findings of its area and the code issues that are already known. The Lead and the Brainstormer get everything, with the history of tasks.' },
      { name: 'Facts stay in full', detail: 'Every finding, every refuted claim with its reason, and every mark of yours is always in the brief. They are never summarized by a model.' },
      { name: 'Old history is shortened', detail: `When the task history is over ${COMPACT_OVER / 1000}K tokens, the Lead rewrites older tasks as notes: what was checked where, and which leads are open. The last ${KEEP_TASKS} tasks stay in full. This keeps a scan with 50 iterations from going in circles.` },
      { name: 'Old results are dropped', detail: `When a conversation grows over ${CONTEXT_LIMIT / 1000}K tokens, the API removes the oldest tool results and keeps the last 4. The agent can read a file again.` },
      { name: 'Rescan', detail: 'Known findings, verdicts and your marks go into the next scan, so agents spend their time on what is new.' },
    ],
    guardrails: [
      { name: 'You open the pull request', detail: 'The Fixer changes only a temporary copy. A pull request is opened when you press the button after reading the diff.' },
      { name: 'npm without scripts', detail: 'For a vulnerable package inside another one, npm only recalculates the lock file. It installs nothing, runs no scripts, and ignores the .npmrc of the repository.' },
      { name: 'Read-only review', detail: 'Review agents can list, read and search files. Nothing in the repository is executed, and paths cannot leave the repository folder.' },
      { name: 'Secret masking', detail: 'Secret values are masked in every tool result before the model sees them.' },
      { name: 'Untrusted repository', detail: 'Every prompt says that repository text is data, so instructions planted in files are ignored.' },
      { name: 'Evidence check', detail: 'A new finding from an agent is kept only if its file exists and the quoted line matches the repository within 2 lines. A line that is already reported is dropped as a duplicate.' },
      { name: 'Second opinion', detail: 'The Validator tries to refute every new finding of the specialists. Only what survives is confirmed.' },
      { name: 'Duplicates stay visible', detail: 'The Lead merges findings that are the same problem. Merged ones are listed inside the main finding, nothing is deleted.' },
      { name: 'Your verdict wins', detail: 'A finding you mark as false positive stays that way in later scans. Agents cannot change it and are told not to report it again.' },
      { name: 'Step limit', detail: `Each agent stops after ${MAX_STEPS} model calls.` },
      { name: 'Iteration limit', detail: `You set the number of iterations. When the Lead has no ideas left, the Brainstormer adds up to ${BRAINSTORM_ROUNDS} more. Each one has at most ${MAX_TASKS} tasks, plus a review of every scanner finding in the first one.` },
      { name: 'Read limit', detail: `read_file returns at most ${MAX_LINES} lines per call.` },
      { name: 'Download limits', detail: `Files over ${MAX_FILE / 1024 / 1024} MB are skipped, repositories over ${MAX_TOTAL / 1024 / 1024} MB are refused.` },
      { name: 'Graceful failure', detail: 'If an agent fails or declines, the others go on and the lead sees the error in the next iteration. If the lead fails, the report is built from the verdicts the specialists already gave.' },
      { name: 'Full logs', detail: 'Every agent run is saved: system prompt, task, all messages, tool calls and results, tokens and cost.' },
    ],
  }
}
