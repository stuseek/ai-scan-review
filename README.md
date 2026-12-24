# AI Scan Review

A web app that scans a public GitHub repository for security problems. Scanners run first, then AI agents check what they found, look for more in the code and write a short report.

![Overview of a scan](docs/overview.png)

## Start

```sh
git clone https://github.com/stuseek/ai-scan-review && cd ai-scan-review && docker compose up --build
```

Open http://localhost:3000. There is a recorded scan of nodejs-goof, it works without a key. To run your own scan with agents, enter an Anthropic API key on the start page. It is kept only in memory.

Without Docker (Node 22.12+): `npm install && npm run dev`, then http://localhost:5173. Tests: `npm test`.

The report of the recorded scan is also in [demo/REPORT.md](demo/REPORT.md).

## How it works

![Scanners give findings to the Lead. The Lead gives tasks to specialists, the Validator checks new findings, and the shared memory goes to the next iteration. Then duplicates are merged and the report is written.](docs/pipeline.png)

## Product decisions

The scanners give 162 findings on nodejs-goof. Nobody reads that many, so the first page shows three things to fix first and the next steps. The full list is on a separate tab.

You can open any agent and read its log. If you mark a finding as false positive, agents can't change that, also in later scans. The app can propose a fix and check it, but you open the pull request yourself.

It only reads code. It does not attack a running app.

## Technical decisions

Backend is Node.js, TypeScript and Fastify, with SQLite for data and server-sent events for progress. It is one process, so it is easy to start.

Known vulnerabilities come from OSV.dev, not from the model. An agent has to quote the line it reports, and if that line is not in the repository, the finding is dropped.

I wrote the agent loop without a framework, it is in `server/agents/loop.ts`. The Lead decides which agents to run, and the code limits what they can change.

All agents use Claude Haiku 5.5. In an early version one scan cost $0.04 on Haiku and $1.03 on Opus 5.5. Haiku was worse on dependencies but good enough on code.

## Coding agents

Claude Code wrote most of the code and tests and the first draft of this README. Codex did the visual design and the final code review. I made the product and architecture decisions and checked the result in the running app.

## Limits

Only public repositories, and the code rules are for JavaScript and TypeScript. After a fix the tests of the repository are not run. Opening a pull request was tested only with a mocked GitHub API.

Next I would add login and private repositories, a queue for scans, and a set of repositories with known issues to measure quality.
