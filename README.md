# AI Scan Review

Scans a public GitHub repository for security problems. Scanners run first, then AI agents check the findings, look for more and write a report.

![Overview of a scan](docs/overview.png)

## Start

```sh
git clone https://github.com/stuseek/ai-scan-review && cd ai-scan-review && docker compose up --build
```

Open http://localhost:3000. You can look at the recorded scan without a key, or enter an Anthropic API key and scan your own repository.

## How it works

![Scanners give findings to the Lead. The Lead gives tasks to specialists, the Validator checks new findings, and the shared memory goes to the next iteration. Then duplicates are merged and the report is written.](docs/pipeline.png)

## Product decisions

- The first page shows what to fix first. The full list is on a separate tab.
- Every agent has a log you can open.
- Agents can't change a finding that you marked as false positive.
- The app can propose a fix, but you open the pull request.
- It only reads code and does not attack a running app.

## Technical decisions

- Node.js, TypeScript, Fastify, SQLite. One process, easy to start.
- Known vulnerabilities come from OSV.dev, not from the model.
- An agent has to quote the line it reports. If the line is not in the repository, the finding is dropped.
- The agent loop is my own, without a framework: `server/agents/loop.ts`.
- All agents use Claude Haiku 5.5. In an early version a scan cost $0.04 on Haiku and $1.03 on Opus 5.5.

## Coding agents

Claude Code wrote most of the code and tests and the first draft of this README. Codex did the visual design and the final code review. I made the product and architecture decisions and checked the result in the running app.

## Limits

Only public repositories, code rules only for JavaScript and TypeScript. Tests of the repository are not run after a fix. Opening a pull request was tested only with a mocked GitHub API.
