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
      { name: 'Conversation', detail: 'New for every run.' },
      { name: 'Shared memory', detail: 'Findings, verdicts, files read, finished tasks. The Lead and the Brainstormer get all of it, a specialist gets the known code issues.' },
      { name: 'Findings and your marks', detail: 'Always in full.' },
      { name: 'Task history', detail: `Over ${COMPACT_OVER / 1000}K tokens the Lead shortens it. The last ${KEEP_TASKS} tasks stay in full.` },
      { name: 'Tool results', detail: `Over ${CONTEXT_LIMIT / 1000}K tokens only the last 4 stay.` },
      { name: 'Rescan', detail: 'Starts with the findings and marks of the last scan.' },
    ],
    guardrails: [
      { name: 'Repository code', detail: 'Never executed. Agents can only read it.' },
      { name: 'Text in the repository', detail: 'Data, not instructions.' },
      { name: 'Secrets', detail: 'Masked before the model sees them.' },
      { name: 'New finding', detail: 'The quoted line must exist. Repeats are dropped. The Validator tries to refute the rest.' },
      { name: 'Duplicates', detail: 'Merged into one finding, not deleted.' },
      { name: 'Your mark', detail: 'Agents cannot change it.' },
      { name: 'Fix', detail: 'Made in a temporary copy. You open the pull request.' },
      { name: 'npm', detail: 'Only recalculates the lock file. No scripts, no .npmrc of the repository.' },
      { name: 'Agent limits', detail: `${MAX_STEPS} model calls per run, ${MAX_LINES} lines per read.` },
      { name: 'Scan limits', detail: `${MAX_TASKS} tasks per iteration (the first can have more), up to ${BRAINSTORM_ROUNDS} extra iterations by the Brainstormer.` },
      { name: 'Download limits', detail: `Files over ${MAX_FILE / 1024 / 1024} MB are skipped, repositories over ${MAX_TOTAL / 1024 / 1024} MB are refused.` },
      { name: 'Agent failure', detail: 'The others go on.' },
      { name: 'Logs', detail: 'Every run is saved in full.' },
    ],
  }
}
