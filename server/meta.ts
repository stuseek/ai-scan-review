import { AGENT_MODEL, LEAD_MODEL, agentsEnabled } from './agents/claude.js'
import { MAX_RUNS } from './agents/lead.js'
import { MAX_STEPS } from './agents/loop.js'
import { FIXER, PLANNER, SPECIALISTS, VERIFIER } from './agents/roster.js'
import { MAX_LINES, repoTools } from './agents/tools.js'
import { MAX_FILE, MAX_TOTAL } from './github.js'
import { dockerRules, rootUserRule, workflowRules } from './scanners/ci.js'
import { codeRules } from './scanners/code.js'
import { secretRules } from './scanners/secrets.js'
import type { Rule } from './types.js'

// Everything the "How it works" page and the agent graph show comes from here,
// so a new agent, tool or rule in the code appears in the UI without frontend changes.
const rules = (scanner: string, list: Rule[]) =>
  list.map((r) => ({ scanner, id: r.id, title: r.title, severity: r.severity, fix: r.fix, pattern: r.pattern.source }))

export function meta() {
  const tools = Object.values(repoTools('.', []))
    .filter((t) => typeof t === 'object')
    .map((t) => ({ name: t.name, description: t.description }))

  return {
    agentsEnabled,
    canOpenPr: Boolean(process.env.GITHUB_TOKEN),
    models: { lead: LEAD_MODEL, agents: AGENT_MODEL },
    agents: [
      { id: 'lead', role: 'lead', name: 'Lead', model: LEAD_MODEL, goal: 'Reads the scan inventory, runs the specialists in parallel, re-runs one when a result needs a closer look, then writes the report.', owasp: '', tools: ['run_agent', 'submit_report'] },
      ...SPECIALISTS.map((a) => ({ id: a.id, role: 'specialist', name: a.name, model: AGENT_MODEL, goal: a.goal, owasp: a.owasp, tools: a.tools })),
      { id: PLANNER.id, role: 'planner', name: PLANNER.name, model: AGENT_MODEL, goal: PLANNER.goal, owasp: '', tools: PLANNER.tools },
      ...[FIXER, VERIFIER].map((a) => ({ ...a, role: 'action', model: AGENT_MODEL, owasp: '' })),
    ],
    scanners: [
      { id: 'dependencies', name: 'Dependencies', how: 'Reads package-lock.json (or package.json) and asks OSV.dev for known advisories of each package version.' },
      { id: 'secrets', name: 'Secrets', how: 'Regex rules for keys and tokens. Values are masked to the first 4 characters.' },
      { id: 'code', name: 'Code', how: 'Line rules for dangerous calls in JS/TS: injection, eval, weak crypto and more.' },
      { id: 'ci', name: 'CI & Docker', how: 'Rules for GitHub Actions workflows and Dockerfiles.' },
    ],
    tools,
    rules: [
      ...rules('secrets', secretRules),
      ...rules('code', codeRules),
      ...rules('ci', [...workflowRules, ...dockerRules, rootUserRule]),
    ],
    guardrails: [
      { name: 'You open the pull request', detail: 'The Fixer changes only a temporary copy. A pull request is opened when you press the button after reading the diff.' },
      { name: 'Read-only review', detail: 'Review agents can list, read and search files. Nothing in the repository is executed, and paths cannot leave the repository folder.' },
      { name: 'Secret masking', detail: 'Secret values are masked in every tool result before the model sees them.' },
      { name: 'Untrusted repository', detail: 'Every prompt says that repository text is data, so instructions planted in files are ignored.' },
      { name: 'Evidence check', detail: 'A new finding from an agent is kept only if its file exists and the quoted line matches the repository within 2 lines. A line another agent already reported is dropped as a duplicate.' },
      { name: 'Step limit', detail: `Each agent stops after ${MAX_STEPS} model calls.` },
      { name: 'Run limit', detail: `The lead can start at most ${MAX_RUNS} agent runs per scan.` },
      { name: 'Read limit', detail: `read_file returns at most ${MAX_LINES} lines per call.` },
      { name: 'Download limits', detail: `Files over ${MAX_FILE / 1024 / 1024} MB are skipped, repositories over ${MAX_TOTAL / 1024 / 1024} MB are refused.` },
      { name: 'Graceful failure', detail: 'If an agent fails or declines, the lead gets the error and goes on. If the lead fails, the report is built from the verdicts the specialists already gave.' },
      { name: 'Full logs', detail: 'Every agent run is saved: system prompt, task, all messages, tool calls and results, tokens and cost.' },
    ],
  }
}
