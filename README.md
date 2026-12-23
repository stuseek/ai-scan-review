# AI Scan Review

Give it a public GitHub repository. Scanners collect facts, a team of AI agents reviews the code, and you get a short list of what to fix first, how to fix it, and how to test the fix.

**[Read the results of a scan](demo/REPORT.md)** of nodejs-goof, a vulnerable demo app.

![Overview of a scan](docs/overview.png)

## Start

You need Docker.

```sh
docker compose up --build
```

Open http://localhost:3000.

**Without an API key** you see the recorded scan of [nodejs-goof](https://github.com/snyk-labs/nodejs-goof): 9 iterations, all agent logs and four proposed fixes. New scans run with the scanners only.

**With a key** the agents run on any public repository. Put `ANTHROPIC_API_KEY` into `.env` (see `.env.example`) and start again.

The recorded scan took 11 minutes and cost $0.16 together with the fixes.

Without Docker (Node 22): `npm install && npm run dev`, then open http://localhost:5173. Tests: `npm test`.

## What to look at

1. **Overview**: top risks, next steps, retest plan.
2. **Findings**: the code, the agent's reason, the Validator's answer. Four findings have a fix with a diff.
3. **Agents**: who ran, when, every tool call, the full log as JSON.
4. **How it works**: the pipeline and the system design for many users.

| Agents at work | A finding with a proposed fix |
|---|---|
| ![Agents](docs/agents.png) | ![Fix](docs/fix.png) |

## How a scan works

```mermaid
flowchart TD
  repo[GitHub tarball] --> scanners
  subgraph scanners[Scanners, in parallel, no AI]
    deps[Dependencies: OSV.dev]
    sec[Secrets]
    code[Code rules]
    ci[CI and Docker]
  end
  scanners --> lead[Lead plans an iteration]
  lead --> spec[Specialists, in parallel:<br/>Dependencies, Injection, Auth, Secrets, Supply chain]
  spec --> val[Validator tries to refute every new finding]
  val -->|next iteration| lead
  lead -->|own iterations done| brain[Brainstormer: 1 to 5 more iterations]
  brain --> spec
  brain -->|done| merge[Lead merges duplicates]
  merge --> plan[Retest Planner]
  plan --> report[Lead writes the report]
```

## Product decisions

- **The result is a decision, not a list.** nodejs-goof gives more than 150 scanner findings. The report starts with three things to fix first and a plan.
- **White-box only.** The app reads code and never attacks a running system. The *retest plan* is the bridge to a running app: endpoint, parameter, login, and what must be true after the fix.
- **Show the work.** Every finding has a line of code and a reason, a new one also has a second opinion. Every agent run has a full log.
- **The user has the last word.** Agents cannot change a finding you marked as false positive, also in later scans.
- **From finding to fix.** *Create fix* changes a temporary copy, and another agent checks it. A pull request is opened only when you press the button. *Revalidate* checks a finding against the newest code.
- **Projects and scans.** A rescan shows what is new and what is fixed.

## Technical decisions

- **Scanners first, agents second.** Known vulnerabilities come from OSV.dev and rules, not from the memory of a model. Agents remove noise, find what rules cannot see (missing authorization, for example), and explain.
- **The Lead decides, the code guarantees.** The Lead chooses who runs and what they look for. The code makes sure that every scanner finding gets to a specialist, every new finding goes to the Validator, the Brainstormer runs, and limits are kept.
- **An agent must prove its finding.** It has to quote a line that exists and is not reported yet. In the recorded scan this rejected 6 findings, and the Validator refuted 5 more.
- **My own agent loop, no framework.** About 130 lines in `server/agents/loop.ts`. Every step is streamed to the UI and saved.
- **Answers have a schema.** An agent finishes by calling a tool with a strict JSON schema. It lists the allowed finding ids, so an answer cannot point to one that does not exist.
- **Context.** Every agent starts with a clean conversation. Findings and user marks are always passed in full. Over 6K tokens the Lead shortens the task history and keeps the last 10 tasks, so a scan can run up to 50 iterations.
- **Claude Haiku 5.5 for all agents.** With an early version, the same repository cost $1.03 on Opus 5.5 and $0.04 on Haiku. Haiku was good enough at code issues and weaker at dependencies: it confirmed all 142 advisories, Opus called 93 of them false positives. `LEAD_MODEL` and `AGENT_MODEL` change the models.
- **Refusals.** Claude declined my first prompts for the Lead and the Planner. Now they say what this is, a defensive review by the owner, and never ask for exploits. If an agent is still declined, the others go on.
- **Fastify, SQLite, server-sent events.** One process, one file. Every step is saved before it is sent, so a page reload shows the full history. The plan for many users (queue, a container per scan, Postgres, object storage) is in the app under *How it works*.
- **Nested packages are fixed without AI.** The app adds `overrides` to package.json and npm recalculates the lock file.

## Security of the app itself

- Repository code is never executed. npm runs with `--ignore-scripts` in an empty folder, with a clean environment.
- Repository text is untrusted. I tested it with a repository that told AI reviewers to mark everything as a false positive. The agents confirmed the real issues and reported the instruction as a finding.
- Secrets are masked before the model or the UI sees them.
- Only `https://github.com/owner/repo` is accepted, with size limits. Links in the archive are not unpacked.
- There is no login, so the server is open only to this computer. The container runs as a normal user.

## How I used coding agents

- **Claude Code** wrote most of the code, the tests and this README's first draft. I made the product and architecture decisions, and reviewed the result in the running app.
- **Codex** did the visual design, based on the Astro UX design system.

Decisions that were mine: white-box and not black-box, a Lead with specialists, a mandatory Brainstormer, the Lead merging duplicates instead of one more agent, a log for every agent, one command to start, and simple code with few abstractions.

Testing on real repositories (nodejs-goof, NodeGoat, juice-shop, express, slugify, itsdangerous) found problems that unit tests did not:
- An agent wrote that the code works with a new major version of a package. It did not. Now a big version step always has a warning.
- A report had no top risks, because the model wrote file names instead of finding ids. That is why the schema lists the ids.
- On a short scan the Lead still had ideas when its iterations ended, so the Brainstormer never ran. Now it always gets at least one.

## Limits

- Public repositories only. Rules are for JavaScript and TypeScript, packages only from npm and the package.json in the root.
- The tests of the repository are not run after a fix.
- With Haiku the Validator is not strict enough, so some low findings are noise.
- Two different problems on the same line are kept as one finding.
- A server restart stops a running scan.
- Opening a pull request is tested only against a mocked GitHub API.

## Next steps

1. Login and private repositories through a GitHub App.
2. A set of repositories with known issues, to measure precision and recall when a prompt or a model changes.
3. A stronger model only for dependencies and validation.
4. An agent that runs the retest plan against a test environment, with permission.

## Code

```
server/            API, scan pipeline, fixes, SQLite
server/scanners/   rules and OSV.dev, no AI
server/agents/     agent loop, roles and prompts, tools, review, context
web/               React UI
demo/              the recorded scan and its report
```
