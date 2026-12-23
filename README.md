# AI Scan Review

Give it a public GitHub repository. Scanners collect facts, a team of AI agents reviews the code, and you get a short list of what to fix first, how to fix it, and how to test the fix.

![Overview of a scan](docs/overview.png)

## Start

You need Docker.

```sh
docker compose up --build
```

Open http://localhost:3000.

**Without an API key** you see one recorded scan of [nodejs-goof](https://github.com/snyk-labs/nodejs-goof), a vulnerable demo app: 7 iterations, all agent logs and four proposed fixes. New scans work too, but only with the rule scanners.

**With a key** the agents run on any public repository:

```sh
cp .env.example .env    # then add ANTHROPIC_API_KEY
docker compose up --build
```

The recorded scan took 11.6 minutes and cost $0.16 together with the fixes. One iteration on a small repository takes 1-2 minutes.

Without Docker (Node 22): `npm install && npm run dev`, then open http://localhost:5173. Tests: `npm test`.

## What to look at

1. **Overview** of the recorded scan: top risks, next steps, and the pentest plan.
2. **Findings**: open one to see the code, the agent's reason and the Validator's answer. Three code findings and one package have a fix with a diff.
3. **Agents**: who ran, when, in parallel with whom, every tool call, and the full log as JSON.
4. **How it works**: pipeline, rules, limits and guardrails. Names, rules and limits on this page come from the code, so they are always up to date. At the bottom is the system design: what runs now, and what I would change for many users.
5. With a key, start a scan and watch it live. Then rescan the same project: known findings and your marks stay.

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
  lead -->|no ideas left| brain[Brainstormer: up to 5 more iterations]
  brain --> spec
  lead -->|done| merge[Lead merges duplicates]
  merge --> plan[Pentest Planner]
  plan --> report[Lead writes the report]
```

## Product decisions

**The result is a decision, not a list.** nodejs-goof gives more than 150 scanner findings. A developer needs three things to fix first and a plan, so the report starts there. The full list is one click away.

**White-box only.** The app reads code and never attacks a running system, so it is safe to try on any public repository. The bridge to a pentest is the *pentest plan*: for each confirmed code finding it gives the endpoint, the parameter, the login needed, and what must be true after the fix.

**Show the work.** People do not trust an AI verdict they cannot check. Every finding has a line of code, a reason and a second opinion, and every agent run has a full log.

**The user has the last word.** You can mark a finding as false positive. Agents cannot change that, in this scan or in later ones.

**From finding to fix.** *Create fix* makes a change in a temporary copy, and another agent checks it. You read the diff. A pull request is opened only when you press the button. *Revalidate* checks a finding against the newest code.

**Projects and scans.** A project is all scans of one repository. A rescan shows what is new and what is fixed.

## Technical decisions

**Scanners first, agents second.** Known vulnerabilities come from OSV.dev and simple rules, not from the memory of a model. Agents remove noise, find what rules cannot see (missing authorization, for example), and explain.

**The Lead decides, the code guarantees.** The Lead chooses who runs and what they look for. Steps that must happen are in code: every scanner finding gets to a specialist, every new finding goes to the Validator, duplicates are merged, and limits are enforced.

**An agent must prove its finding.** It has to quote the line. If the file does not have that line, or the line is already reported, the finding is rejected. In the recorded scan this removed 5 repeated findings, and the Validator refuted 4 more.

**My own agent loop, no framework.** It is about 130 lines in `server/agents/loop.ts`: call Claude, run the tools, send the results, repeat. This made it easy to stream every step to the UI and to save full logs.

**Answers have a schema.** An agent finishes by calling a tool with a strict JSON schema. Where an answer points to a finding, the schema lists the allowed ids, so it cannot point to one that does not exist.

**Context management.**
- Every agent starts with a clean conversation and gets only what it needs.
- Findings, refuted claims, user marks and the list of read files are always passed in full.
- When the history of tasks is over 6K tokens, the Lead rewrites the old part as short notes and keeps the last 10 tasks. This lets a scan run up to 50 iterations.
- Inside one conversation, the API removes old tool results after 30K tokens.

**Model: Claude Haiku 5.5 for all agents.** I ran the same repository on Opus 5.5 with an early version: $1.03 against $0.04 on Haiku. Haiku was good enough at finding code issues. It is weaker at judging dependencies: it confirmed all 142 advisories, while Opus called 93 of them false positives. `LEAD_MODEL` and `AGENT_MODEL` in `.env` change the models.

**Refusals.** Claude has safeguards for security topics. My first prompts for the Lead and the Planner were declined. I changed them to say what this is, a defensive review by the owner, and to ask for expected behaviour and never for exploits. If an agent is still declined, the others go on. A real product should apply for Anthropic's Cyber Verification Program.

**Fastify, SQLite, server-sent events.** One process and one file, no queue and no Redis. Every step is saved before it is sent, so a page reload or a lost connection shows the full history. For many users I would move scans to a queue with workers, open each repository in its own container, and use Postgres. The *System design* section in the app compares both.

**Nested packages are fixed without AI.** The app adds `overrides` to package.json and npm recalculates the lock file. If that does not remove the old version, the app says so.

## Security of the app itself

- Repository code is never executed. npm runs with `--ignore-scripts` in an empty folder, with a clean environment.
- Repository text is untrusted. I tested it with a repository that told AI reviewers to mark everything as a false positive. The agents confirmed the real issues and reported the instruction as a finding.
- Secrets are masked before the model or the UI sees them.
- Only `https://github.com/owner/repo` is accepted. Downloads have size limits, and links in the archive are not unpacked.
- The server is open only to this computer, because there is no login. The container runs as a normal user without extra capabilities.

## How I used coding agents

- **Claude Code** wrote most of the code, the tests and this README's first draft. I made the product and architecture decisions, and reviewed the result in the running app.
- **Codex** did the visual design: it proposed the look (based on the Astro UX design system) and later redesigned all tables and the pipeline diagram.

Decisions that were mine: white-box and not black-box, a Lead with specialists, a mandatory Brainstormer, the Lead merging duplicates instead of one more agent, a log for every agent, one command to start, and simple code with few abstractions.

Testing on real repositories (nodejs-goof, NodeGoat, juice-shop, express, slugify, itsdangerous) found problems that unit tests did not:
- An agent wrote that the code works with a new major version of a package. It did not. Now a big version step always has a warning.
- A report had no top risks, because the model wrote file names instead of finding ids. That is why the schema now lists the ids.
- The model put a part of its answer into the wrong field and nine findings had no verdict. Now such an answer is sent back once.

## Limits

- Public repositories only. Code rules are for JavaScript and TypeScript. Agents can read other languages.
- Only npm, and only the package.json in the root.
- The tests of the repository are not run after a fix. The app checks the syntax and another agent reads the change.
- The Validator is not strict enough with Haiku, so some low findings are noise. 42 findings in the recorded scan are "not sure".
- No login. A server restart stops a running scan.
- Opening a pull request is tested only against a mocked GitHub API.

## Next steps

1. Login and private repositories through a GitHub App.
2. A set of repositories with known issues, to measure precision and recall when a prompt or a model changes.
3. A stronger model only for dependencies and validation.
4. Run the pentest plan against a test environment, with permission.

## Code

```
server/            API, scan pipeline, fixes, SQLite
server/scanners/   rules and OSV.dev, no AI
server/agents/     agent loop, roles and prompts, tools, review, context
web/               React UI
demo/              the recorded scan
```
