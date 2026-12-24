# AI Scan Review

Give it a public GitHub repository. Scanners collect facts, a team of AI agents reviews the code, and you get a short list of what to fix first and how.

**[Read the results of a scan](demo/REPORT.md)** of nodejs-goof, a vulnerable demo app.

![Overview of a scan](docs/overview.png)

## Start

You need Docker.

```sh
git clone https://github.com/stuseek/ai-scan-review && cd ai-scan-review && docker compose up --build
```

Open http://localhost:3000. Open the recorded scan (no key needed), or enter your Anthropic API key and scan any public repository. The key stays in memory.

Without Docker (Node 22.12+): `npm install && npm run dev`, then http://localhost:5173. Tests: `npm test`.

| Agents at work | A finding with a proposed fix |
|---|---|
| ![Agents](docs/agents.png) | ![Fix](docs/fix.png) |

## How a scan works

![Scanners give findings to the Lead. The Lead gives tasks to specialists, the Validator checks new findings, and the shared memory goes to the next iteration. Then duplicates are merged and the report is written.](docs/pipeline.png)

## Product decisions

- **A decision, not a list.** nodejs-goof gives more than 150 scanner findings. The report starts with three things to fix first.
- **White-box only.** The app reads code and never attacks a running system.
- **Show the work.** Every agent run has a full log.
- **The user has the last word.** Agents cannot change a finding you marked as false positive.
- **From finding to fix.** The app proposes a fix and checks it. You open the pull request.

## Technical decisions

- **Scanners first, agents second.** Known vulnerabilities come from OSV.dev and rules. Agents remove noise and find what rules cannot see, for example missing authorization.
- **The Lead decides, the code sets the limits.** The Lead gives tasks to specialists. The Validator checks new findings.
- **An agent must quote the line it reports.** If the line is not in the repository, the finding is dropped.
- **My own agent loop, no framework.** One short file: `server/agents/loop.ts`.
- **Claude Haiku 5.5 for all agents.** In an early version the same scan cost $1.03 on Opus 5.5 and $0.04 on Haiku. Haiku was good enough on code and weaker on dependencies.
- **Fastify, SQLite, server-sent events.** One process, one file with data.
- **Repository code is never executed**, and its text is untrusted for the agents.

## How I used coding agents

- **Claude Code** wrote most of the code, the tests and the first draft of this README.
- **Codex** did the visual design and the final code review.
- I made the product and architecture decisions and reviewed the result in the running app.

## Limits

- Public repositories only. Code rules are for JavaScript and TypeScript, packages only from npm.
- The tests of the repository are not run after a fix.
- Opening a pull request is tested only against a mocked GitHub API.

## Next steps

Login and private repositories, a set of repositories with known issues to measure quality, and a queue with one container per scan.
