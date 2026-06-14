# testdev

**One CLI to audit code, websites, Solana programs, real project execution, and browser behavior.**

`testdev` rolls a linter, dependency scanner, website checker, blockchain explorer, end-to-end runner, and browser-automation agent into one command-line tool. Every engine returns the same `Finding` shape, feeds the same weighted score, and renders through the same reporting pipeline.

The result is one comparable **0-100 health score** with an **A-F grade** across radically different targets, from "is this repository safe to merge?" to "does this deployed dApp actually work in a browser?"

## Table of Contents

- [The Problem It Solves](#the-problem-it-solves)
- [Super-powers](#super-powers)
- [Feature Matrix](#feature-matrix)
- [Requirements](#requirements)
- [Installation](#installation)
- [Quick Start](#quick-start)
- [Commands](#commands)
- [The Five Engines in Depth](#the-five-engines-in-depth)
  - [1. Local Project Audit](#1-local-project-audit)
  - [2. Website Audit](#2-website-audit)
  - [3. Solana Audit and Diagnostics](#3-solana-audit-and-diagnostics)
  - [4. Run and Smoke Test](#4-run-and-smoke-test)
  - [5. LLM Browser Agent](#5-llm-browser-agent)
- [Architecture](#architecture)
- [Finding Model](#finding-model)
- [Scoring](#scoring)
- [Output Formats and CI Gating](#output-formats-and-ci-gating)
- [Configuration](#configuration)
- [Project Structure](#project-structure)
- [Development](#development)
- [Roadmap](#roadmap)
- [FAQ](#faq)

## The Problem It Solves

A normal release check forces developers to jump between specialized tools that produce unrelated formats, severity systems, and exit behavior. `testdev` turns those separate questions into one workflow.

| Tool you would usually need | Question it answers in `testdev` |
| --- | --- |
| Dependency scanner and license checker | Are dependencies vulnerable, outdated, unused, risky, or missing a lockfile? |
| Linter, TypeScript checker, and source scanner | Is the repository strict, maintainable, and free from obvious dangerous patterns? |
| Secret scanner and Git history inspection | Did credentials or private key material leak into the working tree or repository history? |
| Website header and SEO checker | Is the deployed website using HTTPS, security headers, metadata, and `robots.txt`? |
| Solana explorer and ad hoc RPC scripts | Who owns this account, is the program upgradeable, and are token authorities active? |
| Transaction debugger | Why did this Solana transaction fail, which program failed, and what should be fixed? |
| Build runner and smoke-test script | Can the project install, typecheck, test, build, boot, and serve its routes? |
| Browser automation framework | Does the application survive exploratory user interaction without console or request failures? |
| CI policy script | Should this result block a merge based on severity or minimum score? |

## Super-powers

### 1. Five domains, one model

Static repositories, deployed websites, on-chain Solana state, live project execution, and LLM-guided browser testing all return the same `AuditResult` and `Finding` contracts. New consumers do not need five parsers.

### 2. Unified scoring

Every engine uses the same severity penalties and A-F grading thresholds. A local audit and a website audit can be evaluated with the same CI policy even though their checks are completely different.

### 3. Static and dynamic verification

`testdev` does more than inspect files. The run engine installs dependencies, typechecks, runs tests, builds the project, starts its server, discovers routes, and sends real HTTP requests.

### 4. Exploratory LLM agent

The Playwright agent snapshots visible controls, asks an OpenAI-compatible model for one safe action, executes it, and repeats. It captures console errors, page errors, failed HTTP responses, and a readable action log without requiring a hand-authored test script.

### 5. Solana-native anti-rug and diagnostics

The Solana engine understands mint authority, freeze authority, upgrade authority, account ownership, executable state, transaction logs, Anchor errors, custom program errors, compute exhaustion, missing signers, invalid PDAs, and common account-state failures.

### 6. Every finding can carry a fix

Findings are designed to explain both the problem and the next action. The `fix` field travels through terminal tables and JSON output, making reports useful to humans, CI systems, and coding agents.

### 7. CI-ready by default

Use `--json` for machine-readable output, `--ci` to fail on critical or high findings, and `--min-score` to enforce a shared quality threshold. These flags work across all engines.

### 8. Crafted terminal UX

The interactive experience includes a Slant figlet banner, teal-to-indigo-to-violet gradient, severity icons, spinners, wrapped tables, and a boxed score panel. The visual layer is separate from audit logic, so JSON remains clean.

## Feature Matrix

| Engine or command | Static | Dynamic | On-chain | LLM | Primary output |
| --- | :---: | :---: | :---: | :---: | --- |
| `local` | Yes | No | No | No | Dependency, code, security, test, CI, and hygiene findings |
| `web` | Yes | Network fetch | No | No | HTTPS, security-header, SEO, and crawler findings |
| `solana` | No | RPC read | Yes | No | Program or SPL mint authority audit |
| `account` | No | RPC read | Yes | No | Owner, balance, data size, executable state, and rent epoch |
| `tx` | No | RPC read | Yes | No | Failure diagnosis, logs, compute, fee, instruction, and CPI metadata |
| `test` | No | Yes | No | No | Install, typecheck, test, build, server, and route results |
| `agent` | No | Yes | No | Yes | Browser actions, runtime errors, and failed requests |

All Solana operations are read-only. `testdev` does not sign or submit transactions.

## Requirements

- Node.js 20 or newer
- npm, pnpm, or Yarn for projects tested by the run engine
- A reachable Solana RPC endpoint for on-chain commands
- Chromium and an OpenAI-compatible API key for the browser agent

## Installation

```bash
npm install
npm run build
npm link
```

Install Chromium before using the agent:

```bash
npx playwright install chromium
```

## Quick Start

```bash
# Open the interactive menu
testdev

# Audit the current repository
testdev local .

# Audit a deployed website
testdev web https://example.com

# Audit a Solana program or SPL mint
testdev solana <PROGRAM_ID>
testdev solana <MINT_ADDRESS> --token

# Inspect an account or diagnose a transaction
testdev account <ACCOUNT_ADDRESS>
testdev tx <TRANSACTION_SIGNATURE>

# Execute a project and smoke-test discovered routes
testdev test ./my-app --port 3000

# Explore a website through an LLM-controlled browser
testdev agent http://localhost:3000 --steps 12
```

## Commands

| Command | Purpose |
| --- | --- |
| `testdev` | Open the looping interactive menu |
| `testdev local [path]` | Run the five-category static repository audit |
| `testdev web <url>` | Audit website transport, headers, metadata, and `robots.txt` |
| `testdev solana <id>` | Audit a Solana program account |
| `testdev solana <id> --token` | Audit an SPL mint and its authorities |
| `testdev account <address>` | Inspect a Solana account without changing state |
| `testdev tx <signature>` | Diagnose a confirmed Solana transaction |
| `testdev test [path]` | Install, verify, start, and smoke-test a local project |
| `testdev agent <url>` | Run exploratory browser QA through an LLM |

Global flags:

```text
--json              Print only the AuditResult JSON
--ci                Exit 1 when a critical or high finding exists
--min-score <n>     Exit 1 when the score is below n
```

Solana commands accept `--rpc <url>`. The run command accepts `--port <number>`, and the agent accepts `--steps <number>`.

## The Five Engines in Depth

### 1. Local Project Audit

The local engine reads the project tree while skipping generated and dependency directories. It groups findings into five categories.

#### A. Dependencies

- Runs `npm audit` and maps vulnerability levels into the shared severity model.
- Uses `npm outdated` to separate major upgrades from minor or patch updates.
- Detects dependencies that are not referenced in source files, with exclusions for common tooling packages.
- Inspects installed dependency licenses for GPL, AGPL, LGPL, and SSPL risk.
- Reports a missing npm, pnpm, or Yarn lockfile.

#### B. Code quality

- Checks TypeScript `strict` mode and recommended compiler flags.
- Detects the presence of an ESLint configuration.
- Reports source files longer than 400 lines.
- Counts `TODO`, `FIXME`, `HACK`, and `XXX` markers.
- Builds a relative-import graph and reports circular dependencies.

#### C. Security

- Scans source files using secret-pattern rules.
- Checks whether `.env` is protected by `.gitignore`.
- Looks through Git history for committed environment and key files.
- Flags `eval`, `new Function`, unsafe HTML injection, and interpolated shell commands.
- Detects secret-looking `NEXT_PUBLIC_*` values exposed to clients.
- Reports suspicious `preinstall`, `install`, and `postinstall` lifecycle scripts.

#### D. Testing and CI

- Detects common JavaScript and TypeScript test frameworks.
- Checks for a CI workflow directory.
- Checks for Husky pre-commit hooks.

#### E. Hygiene and Next.js

- Checks for `LICENSE`, `README.md`, `CHANGELOG.md`, `SECURITY.md`, and `.editorconfig`.
- Verifies that the Node version is pinned through `.nvmrc` or `engines.node`.
- Checks whether `.gitignore` covers `node_modules`, `.env`, and `dist`.
- Requires an explicit `next.config` when Next.js is installed.

### 2. Website Audit

The website engine follows redirects and evaluates the final HTTP response. It reports non-HTTPS targets and checks these headers:

- `Strict-Transport-Security`
- `Content-Security-Policy`
- `X-Frame-Options`
- `X-Content-Type-Options`
- `Referrer-Policy`

It then checks the HTML for a title, meta description, and Open Graph image, and requests `/robots.txt` from the target origin. The current engine is intentionally lightweight; deeper Lighthouse, accessibility, and link crawling are roadmap items.

### 3. Solana Audit and Diagnostics

RPC resolution follows this priority:

1. Explicit `--rpc <url>`
2. `TESTDEV_RPC`
3. `SOLANA_RPC_URL`
4. Public mainnet-beta RPC

#### Program audit

`testdev solana <PROGRAM_ID>` loads the account and checks whether it exists and is executable. For programs owned by the upgradeable BPF loader, it reads the ProgramData address from the program account, then checks whether the optional upgrade authority remains active. Revoked authority is reported as immutable.

#### SPL mint audit

`testdev solana <MINT> --token` reads the mint and reports:

- Active mint authority, meaning supply can still be increased
- Active freeze authority, meaning token accounts can be frozen
- Current raw supply and decimals

#### Account inspection

`testdev account <ADDRESS>` validates the public key and reports owner, known program name, lamports, SOL balance, data length, executable state, and rent epoch.

#### Transaction diagnosis

`testdev tx <SIGNATURE>` loads a confirmed parsed transaction and exposes slot, timestamp, fee, compute units, instruction count, inner-instruction groups, failed program, and the latest program logs.

The diagnostic layer recognizes common failure patterns, including:

- Anchor constraint and custom `6xxx` errors
- PDA seed mismatch
- Missing signer
- Expired blockhash
- Uninitialized or incorrectly owned accounts
- Compute-budget exhaustion
- Insufficient funds
- Account data that is too small

### 4. Run and Smoke Test

The run engine detects the package manager from `pnpm-lock.yaml`, `yarn.lock`, or the npm fallback. It performs this sequence:

```text
install -> typecheck -> test -> build -> start -> smoke-test routes -> stop server
```

- Installation failure stops the run immediately.
- Typechecking runs when `tsconfig.json` exists.
- Tests and builds run when corresponding package scripts exist.
- The server uses `start`, falling back to `dev`, with `PORT` injected into its environment.
- Port readiness is polled for up to 60 seconds.
- The detached server process is terminated after the smoke test.

Route discovery supports both Next.js routers:

- App Router: `app/` or `src/app/`, including route groups while skipping dynamic segments, private folders, and parallel routes.
- Pages Router: `pages/` or `src/pages/`, skipping special pages, dynamic routes, and API routes.
- A maximum of 15 routes is requested to keep the run bounded.

### 5. LLM Browser Agent

The agent launches Playwright Chromium and records browser console errors, page exceptions, and responses with status 400 or greater.

Each iteration follows this loop:

```text
navigate -> snapshot visible controls -> ask LLM for one JSON action
         -> execute action -> wait -> collect errors -> repeat
```

Snapshots contain up to 60 visible links, buttons, inputs, selects, textareas, and ARIA controls. The model can return `click`, `fill`, `goto`, or `done`.

Guardrails instruct the model to:

- Avoid logout, deletion, payment, and other destructive or irreversible actions
- Avoid external links
- Fill forms with safe dummy data
- Execute one action at a time
- Stop after the important flows have been exercised

The default limit is 12 steps. The completed action log is returned in `meta.steps`.

## Architecture

```text
                         +--------------------+
bin/testdev.mjs -------> | src/index.ts       |
                         | commands + menu    |
                         +---------+----------+
                                   |
                 +-----------------+-----------------+
                 |                 |                 |
                 v                 v                 v
        +----------------+  +--------------+  +----------------+
        | src/audits/    |  | src/core/    |  | src/ui/        |
        | local.ts       |  | types.ts     |  | theme.ts       |
        | web.ts         |  | score.ts     |  | report.ts      |
        | solana.ts      |  +------+-------+  +--------+-------+
        | solanaDev.ts   |         |                   |
        | runLocal.ts    |         +---------+---------+
        | agent.ts       |                   |
        +-------+--------+                   v
                |                     AuditResult output
                v
        +----------------+
        | src/utils/     |
        | exec.ts        |
        | patterns.ts    |
        +----------------+
```

`src/index.ts` owns command routing and interactive prompts. Audit modules gather findings. Core modules define contracts and scoring. UI modules render human output. Utilities contain reusable process and pattern helpers.

## Finding Model

Every engine returns the same structure:

```ts
type Severity = "critical" | "high" | "medium" | "low" | "pass";

interface Finding {
  severity: Severity;
  rule: string;
  message: string;
  fix?: string;
}

interface AuditResult {
  target: string;
  kind: "local" | "web" | "solana" | "run" | "agent";
  findings: Finding[];
  meta?: Record<string, unknown>;
}
```

The stable shape is the central design choice: report rendering, scoring, JSON output, and CI gates do not need engine-specific logic.

## Scoring

| Severity | Penalty |
| --- | ---: |
| Critical | 25 |
| High | 12 |
| Medium | 5 |
| Low | 1 |
| Pass | 0 |

```text
score = max(0, 100 - sum(finding penalties))
```

| Score | Grade |
| --- | --- |
| 90-100 | A |
| 80-89 | B |
| 70-79 | C |
| 60-69 | D |
| 0-59 | F |

The score is a consistent triage signal, not a substitute for a professional security audit.

## Output Formats and CI Gating

The default terminal report sorts non-pass findings by severity and prints columns for severity, rule, message, and fix. It then renders the score, grade, and severity counts.

Use pure JSON for scripts:

```bash
testdev --json local . > audit.json
testdev --json tx <SIGNATURE>
```

Block CI when critical or high findings exist:

```bash
testdev --ci local .
```

Enforce a minimum score:

```bash
testdev --min-score 80 web https://example.com
```

Combine gates when needed:

```bash
testdev --json --ci --min-score 85 local .
```

The process exits with code `1` when either configured gate fails.

## Configuration

| Variable | Purpose | Default |
| --- | --- | --- |
| `TESTDEV_RPC` | Preferred Solana RPC endpoint | Not set |
| `SOLANA_RPC_URL` | Secondary Solana RPC endpoint | Not set |
| `OPENAI_API_KEY` | Primary LLM API key | Required for `agent` |
| `TESTDEV_LLM_KEY` | Fallback LLM API key | Not set |
| `OPENAI_BASE_URL` | OpenAI-compatible API base URL | `https://api.openai.com/v1` |
| `TESTDEV_MODEL` | Browser-agent model | `gpt-4o-mini` |
| `PORT` | Server port used by the tested project | `3000` |

PowerShell example:

```powershell
$env:TESTDEV_RPC = "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY"
$env:OPENAI_API_KEY = "sk-..."
$env:TESTDEV_MODEL = "gpt-4o-mini"
```

See [RPC.md](RPC.md) for RPC setup and [TESTING.md](TESTING.md) for dynamic and agent testing.

## Project Structure

```text
testdev/
|-- bin/
|   `-- testdev.mjs              # executable shim that loads dist/index.js
|-- src/
|   |-- index.ts                 # Commander commands and interactive menu
|   |-- audits/
|   |   |-- local.ts             # five-category repository audit
|   |   |-- web.ts               # website headers, HTTPS, SEO, robots
|   |   |-- solana.ts            # program and SPL mint authority audit
|   |   |-- solanaDev.ts         # account inspection and tx diagnosis
|   |   |-- solanaDev.test.ts    # log-diagnosis unit tests
|   |   |-- runLocal.ts          # install/build/start/route smoke test
|   |   `-- agent.ts             # Playwright + LLM exploratory agent
|   |-- core/
|   |   |-- types.ts             # Finding and AuditResult contracts
|   |   `-- score.ts             # severity weights and A-F grades
|   |-- ui/
|   |   |-- theme.ts             # banner, colors, icons, spinner, panel
|   |   `-- report.ts            # findings table and score output
|   `-- utils/
|       |-- exec.ts              # child-process helper
|       `-- patterns.ts          # secret-detection patterns
|-- .superstack/
|   |-- build-context.md         # structured build/debug context
|   `-- idea-context.md          # Colosseum landscape analysis
|-- package.json                 # scripts, CLI metadata, dependencies
|-- tsconfig.json                # strict NodeNext TypeScript config
|-- README.md                    # product and engineering documentation
|-- PRD.md                       # full reproduction specification
|-- RPC.md                       # Solana RPC setup
|-- TESTING.md                   # run and browser-agent guide
|-- TUTORIAL.md                  # Indonesian and English quick tutorial
|-- GRANT_APPLICATION.md         # Agentic Engineering Grant draft
|-- skills-lock.json             # installed skill metadata
`-- .gitignore
```

Generated `dist/`, installed `node_modules/`, local agent skills, and private session transcripts are intentionally omitted from the source tree above.

## Development

```bash
# Run directly from TypeScript
npm run dev

# Compile src/ into dist/
npm run build

# Build and run Node's test runner
npm test
```

The project uses ESM, TypeScript `strict` mode, `NodeNext` module resolution, and an ES2022 target.

## Roadmap

- Configuration file for ignored rules, custom severities, timeouts, and excluded paths
- SARIF and standalone HTML reports
- Baseline mode that fails only on newly introduced findings
- Deeper website checks through Lighthouse, accessibility audits, TLS inspection, and broken-link crawling
- Token-2022 extension and token-account decoding
- Transaction simulation and richer CPI trace visualization
- Workspace-aware monorepo audits for npm, pnpm, Turborepo, and Nx
- Safe deterministic auto-fixes with a `--dry-run` preview
- Screenshot capture and replayable sessions for the browser agent
- Public package release and documented rule/plugin API

## FAQ

### Is testdev a replacement for a professional security audit?

No. It is a fast, repeatable triage and quality-gating tool. Its findings can expose obvious risks and guide investigation, but they do not prove that a codebase or Solana program is secure.

### Does the Solana engine modify accounts or send transactions?

No. Program, mint, account, and transaction commands use read-only RPC calls. No wallet, private key, signature, or transaction submission is required.

### Why can a project receive a low score from many small findings?

The model intentionally accumulates penalties so recurring hygiene problems remain visible. Use the severity counts and individual fixes alongside the headline score rather than treating the grade as the only signal.

### Can the browser agent use a non-OpenAI provider?

Yes, when the provider exposes an OpenAI-compatible `/chat/completions` API with JSON response-format support. Set `OPENAI_BASE_URL`, `TESTDEV_MODEL`, and either supported API-key variable.

### Why does route discovery skip dynamic Next.js routes?

Dynamic routes need concrete parameter values that cannot be inferred safely from the filesystem alone. The smoke-test engine skips them to avoid false failures; the browser agent can still discover and exercise links to concrete dynamic pages.
