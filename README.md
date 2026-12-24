# AI Scan Review

Give it a public GitHub repository. Scanners collect facts, a team of AI agents reviews the code, and you get a short list of what to fix first and how.

**[Read the results of a scan](demo/REPORT.md)** of nodejs-goof, a vulnerable demo app.

![Overview of a scan](docs/overview.png)

## Start

You need Docker.

```sh
git clone https://github.com/stuseek/ai-scan-review && cd ai-scan-review && docker compose up --build
```

Open http://localhost:3000. On the start page you can:

- **open the recorded scan**, no key needed: 9 iterations, all agent logs, five proposed fixes;
- **enter your Anthropic API key** and scan any public repository. The key stays in memory. Or put it into `.env`, see `.env.example`.

Without a key a new scan runs with the scanners only. The recorded scan took 13 minutes and cost about $0.18 with the fixes.

Without Docker (Node 22.12 or newer): `npm install && npm run dev`, then http://localhost:5173. Tests: `npm test`.

| Agents at work | A finding with a proposed fix |
|---|---|
| ![Agents](docs/agents.png) | ![Fix](docs/fix.png) |

## How a scan works

![Scanners give findings to the Lead. The Lead gives tasks to specialists, the Validator checks new findings, and the shared memory goes to the next iteration. Then duplicates are merged and the report is written.](docs/pipeline.png)

## Product decisions

- **The result is a decision, not a list.** nodejs-goof gives more than 150 scanner findings. The report starts with three things to fix first.
- **White-box only.** The app reads code and never attacks a running system. The retest plan is the bridge to one: endpoint, parameter, login, and what must be true after the fix.
- **Show the work.** You can open every agent run and see each tool call and the full log.
- **The user has the last word.** Agents cannot change a finding you marked as false positive, also in the next scans.
- **From finding to fix.** *Create fix* changes a temporary copy and checks the result. You open the pull request, and only when the check passed.

## Technical decisions

- **Scanners first, agents second.** Known vulnerabilities come from OSV.dev and rules, not from the memory of a model. Agents remove noise and find what rules cannot see, for example missing authorization.
- **The Lead decides, the code sets the limits.** The Lead chooses who runs and what they look for. The code sends scanner findings to the right specialist, new findings to the Validator, and lets an agent change only the findings it was given.
- **An agent must quote the line it reports.** If the line is not in the repository, or an agent reported it earlier, the finding is dropped.
- **No answer is not "no problem".** If OSV.dev or npm fails, the scan or the fix fails too. If the code does not show the answer, the finding stays *unsure*.
- **My own agent loop, no framework.** It is one short file, `server/agents/loop.ts`. An agent finishes by calling a tool with a strict JSON schema.
- **Context.** Every agent run starts with a clean conversation. The Lead, the Brainstormer and the specialists get a brief from the shared memory. When the task history gets over 6K tokens, the Lead shortens it and keeps the last 10 tasks.
- **Claude Haiku 5.5 for all agents.** In an early version the same scan cost $1.03 on Opus 5.5 and $0.04 on Haiku. Haiku was good enough on code and weaker on dependencies. `LEAD_MODEL` and `AGENT_MODEL` change the models.
- **Refusals.** Claude declined my first prompts for the Lead and the Planner. Now they say that this is a defensive review for the owner, and do not ask for exploits.
- **Fastify, SQLite, server-sent events.** One process, one file. Every step is saved before it is sent, so a page reload shows the full history.

For many users I would change this:

![A queue, one container per scan, a proxy with the keys, Postgres, and object storage for agent logs](docs/system-design.png)

## Security of the app itself

- Repository code is never executed. npm only recalculates a lock file, with `--ignore-scripts`, in an empty folder and a clean environment.
- Repository text is untrusted. I tried a repository that told AI reviewers to mark everything as a false positive. The agents confirmed the real issues and reported the instruction.
- Values that match known secret patterns are masked before the model or the UI sees them.
- Only `https://github.com/owner/repo` is accepted, with size limits. Links in the archive are not unpacked.
- There is no login, so the port is open only to this computer.

## How I used coding agents

- **Claude Code** wrote most of the code, the tests and the first draft of this README. I made the product and architecture decisions and reviewed the result in the running app.
- **Codex** did the visual design, based on the Astro UX design system, and the final code review. The review found real bugs, for example two edits of one file in the same answer overwrote each other. They are fixed and have tests.

Decisions that were mine: white-box, a Lead with specialists, a mandatory Brainstormer, the Lead merging duplicates instead of one more agent, a log for every agent, one command to start, and simple code with few abstractions.

## Limits

- Public repositories. Code rules are for JavaScript and TypeScript, packages only from npm and the root package.json.
- The tests of the repository are not run after a fix.
- Results change from scan to scan, and some low findings are noise.
- A server restart stops a running scan.
- Opening a pull request is tested only against a mocked GitHub API.

## Next steps

1. Login and private repositories through a GitHub App.
2. A set of repositories with known issues, to measure precision and recall when a prompt or a model changes.
3. A stronger model for dependencies and validation.
4. An agent that runs the retest plan against a test environment, with permission.
