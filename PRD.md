# testdev — PRD & 100% Reproduction Spec

> **Purpose.** This document is a complete Product Requirements Document for the `testdev` CLI. It is written so that an engineer or an AI coding agent can rebuild the project **exactly** as it currently exists. Sections 1–12 are the specification; the **Appendix (Full Source)** at the end contains every file verbatim. If you only want a byte-perfect rebuild: recreate the file tree in Section 10 and paste each file from the Appendix.

## 0. Reproduction prompt (paste this to an AI agent)

> Build a Node.js + TypeScript (ESM) CLI named **testdev** exactly as specified in this document. Use the exact dependencies and versions in Section 9, the exact file tree in Section 10, and the exact file contents in the Appendix. Do not add, rename, or remove files. After creating files, `npm install && npm run build && npm link` must produce a working global `testdev` command with the commands described in Section 4.

## 1. Product overview

`testdev` is a single CLI that audits and tests three kinds of targets and can also run a project for real:

- **Local project** — static audit (dependencies, code quality, security, testing/CI, hygiene).
- **Website** — static audit (headers, SSL, SEO).
- **Solana smart contract / SPL token** — on-chain read-only audit.
- **Run & smoke test** — actually install, build, run tests, start the server and hit routes.
- **AI agent** — drive a real browser with an LLM to exercise features and catch runtime errors.

Output is a colorized findings table + a 0–100 score with an A–F grade. A `--json` mode and CI gates make it pipeline-friendly.

## 2. Goals / non-goals

**Goals:** one tool for multiple targets; modern terminal UX; actionable findings with a `fix` hint; machine-readable output; read-only safety for on-chain.

**Non-goals (current version):** no auto-fixing, no HTML/PDF export, no plugin system, no publishing to npm (used locally via `npm link`).

## 3. Use cases

- Pre-commit / pre-deploy sanity audit of a repo.
- Quick health check of a deployed website.
- Anti-rug checklist for a Solana program/token (mint/freeze/upgrade authority).
- CI gate that fails on critical/high findings or below a score threshold.
- Exploratory functional testing of a running web app via an AI agent.

## 4. CLI surface (commands & flags)

| Command | Purpose |
| --- | --- |
| `testdev` | Interactive mode — menu that **loops** until you choose Exit |
| `testdev local [path]` | Static audit of a local project (default `.`) |
| `testdev web <url>` | Static audit of a website |
| `testdev solana <id> [--token] [--rpc <url>]` | Audit a program; `--token` audits an SPL mint |
| `testdev test [path] [--port <n>]` | Install → typecheck → test → build → start → smoke-test routes |
| `testdev agent <url> [--steps <n>]` | AI-driven exploratory browser test |

**Global flags:** `--json` (machine-readable), `--ci` (exit 1 on any critical/high), `--min-score <n>` (exit 1 below threshold).

## 5. Functional requirements per module

### 5.1 Local static audit (`src/audits/local.ts`) — 5 categories
- **A. Dependencies:** `npm audit` vulnerabilities; outdated packages (major vs minor/patch); possibly-unused dependencies (name not referenced in source, with an ignore-list for tooling deps); copyleft license risk (GPL/AGPL/LGPL/SSPL among installed `node_modules`); missing lockfile.
- **B. Code quality:** TS `strict` + recommended flags (`noUncheckedIndexedAccess`, `noImplicitOverride`, `noFallthroughCasesInSwitch`); ESLint config presence; files >400 lines; TODO/FIXME/HACK/XXX count; circular import detection (relative-import graph DFS).
- **C. Security:** secret pattern scan of working files; `.env`/key files present in **git history**; dangerous patterns (`eval`, `new Function`, `dangerouslySetInnerHTML`, shell interpolation); `NEXT_PUBLIC_*` secret-looking vars; suspicious `pre/postinstall` scripts.
- **D. Testing & CI:** test framework dependency present; CI workflow dir present; husky pre-commit hooks.
- **E. Hygiene & Next.js:** LICENSE/README/CHANGELOG/SECURITY.md/.editorconfig; pinned Node version (`.nvmrc`/`engines.node`); `.gitignore` lists `node_modules`/`.env`/`dist`; `next.config` present when `next` is a dependency.

### 5.2 Website static audit (`src/audits/web.ts`)
- Fetch the URL; flag non-HTTPS; check 5 security headers (HSTS, CSP, X-Frame-Options, X-Content-Type-Options, Referrer-Policy); basic SEO (`<title>`, meta description, OG image); `robots.txt` presence.

### 5.3 Solana audit (`src/audits/solana.ts`)
- RPC resolution order: `--rpc` > `TESTDEV_RPC` > `SOLANA_RPC_URL` > public mainnet-beta.
- `--token`: read mint; flag active mint authority and freeze authority; report supply/decimals.
- Program: load account; flag not-found / not-executable; for the upgradeable BPF loader, inspect ProgramData to determine if an upgrade authority is still set (upgradeable = medium) vs revoked (immutable = pass).

### 5.4 Run & smoke test (`src/audits/runLocal.ts`)
- Detect package manager from lockfile (pnpm/yarn/npm).
- Steps: install → (typecheck if tsconfig) → (test if script) → (build if script) → start `start` else `dev`, wait for the port, then smoke-test discovered routes.
- Route discovery: Next.js App Router (`app/`, `src/app/`, skip dynamic `[param]`, descend route groups `()`/`_`/`@`) and Pages Router (`pages/`, `src/pages/`, skip `_`/`[`/`api`). Cap at 15 routes.
- The server is spawned detached and killed (process group) after smoke tests.

### 5.5 AI agent (`src/audits/agent.ts`)
- Requires `OPENAI_API_KEY` (or `TESTDEV_LLM_KEY`). Config: `OPENAI_BASE_URL` (default `https://api.openai.com/v1`), `TESTDEV_MODEL` (default `gpt-4o-mini`).
- Launch Playwright Chromium; collect `console` errors, `pageerror`, and responses with status ≥ 400.
- Each step: snapshot up to 60 visible interactive elements (tag/type/text), tag them with `data-td-idx`, send to the LLM, parse a JSON action, execute it. Actions: `click`, `fill`, `goto`, `done`. Default max 12 steps.
- The LLM is instructed to avoid destructive actions and external links and to use safe dummy data for forms.
- Findings: console errors (medium), failed requests (high); plus a step-by-step log in `meta.steps`.

## 6. Scoring & severity model (`src/core/score.ts`)

- Severity weights (penalty): **critical 25, high 12, medium 5, low 1, pass 0**.
- `score = max(0, 100 − sum(weights))`.
- Grade: **A ≥ 90, B ≥ 80, C ≥ 70, D ≥ 60, else F**.
- Report sorts issues by severity (critical first) and prints a counts line per severity.

## 7. UX / visual spec (`src/ui/theme.ts`, `src/ui/report.ts`)

- Banner: `figlet` font **Slant**, colored with a gradient of **#2dd4bf → #6366f1 → #a855f7**; subtitle `developer auditor • v<version>`.
- Severity icons: 🔴 critical, 🟠 high, 🟡 medium, 🔵 low, 🟢 pass.
- Spinner: `nanospinner`, color cyan, with `.success`/`.error`.
- Findings table: `cli-table3`, columns SEV/RULE/MESSAGE/FIX, widths `[6,20,40,32]`, word wrap.
- Score panel: `boxen`, round border, magenta, centered title `SCORE`.
- Interactive mode loops (menu → run → "Run another?") until Exit/cancel. All user-facing text is **English**.

## 8. Configuration & environment variables

| Variable | Used by | Default |
| --- | --- | --- |
| `TESTDEV_RPC` / `SOLANA_RPC_URL` | solana | public mainnet-beta |
| `OPENAI_API_KEY` / `TESTDEV_LLM_KEY` | agent | (required for agent) |
| `OPENAI_BASE_URL` | agent | `https://api.openai.com/v1` |
| `TESTDEV_MODEL` | agent | `gpt-4o-mini` |
| `PORT` | run/test | `3000` |

One-time browser setup for the agent: `npx playwright install chromium`.

## 9. Tech stack & exact dependency versions

- **Runtime:** Node ≥ 20, TypeScript, ESM (`"type": "module"`, `module`/`moduleResolution` = `NodeNext`, target ES2022).
- **Dependencies:** see `package.json` in the Appendix (exact semver ranges). Key libs: `commander`, `@clack/prompts`, `picocolors`, `figlet`, `gradient-string`, `boxen`, `nanospinner`, `cli-table3`, `@solana/web3.js`, `@solana/spl-token`, `playwright`, `lighthouse`.
- **Dev:** `typescript`, `tsx`, `@types/node`, `@types/figlet`.

## 10. Project structure (file tree)

```text
testdev/
├─ package.json
├─ tsconfig.json
├─ .gitignore
├─ bin/
│  └─ testdev.mjs            # shebang shim -> dist/index.js
├─ src/
│  ├─ index.ts               # entrypoint: commander + interactive loop
│  ├─ ui/
│  │  ├─ theme.ts            # banner, colors, spinner, panel
│  │  └─ report.ts           # findings table + score panel
│  ├─ core/
│  │  ├─ types.ts            # Severity, Finding, AuditResult
│  │  └─ score.ts            # scoring + grade
│  ├─ audits/
│  │  ├─ local.ts            # static local audit (5 categories)
│  │  ├─ web.ts              # static website audit
│  │  ├─ solana.ts           # on-chain audit (program / SPL token)
│  │  ├─ runLocal.ts         # run & smoke test
│  │  └─ agent.ts            # AI-driven browser exploration
│  └─ utils/
│     ├─ exec.ts             # child_process wrapper
│     └─ patterns.ts         # secret-leak regexes
├─ README.md
├─ RPC.md                    # RPC setup (Helius etc.)
├─ TESTING.md                # dynamic test/agent docs
├─ TUTORIAL.md               # bilingual user tutorial (ID/EN)
└─ PRD.md                    # this document
```

## 11. Build, install, run

```bash
npm install
npm run build         # tsc -> dist/
npm link              # global `testdev`
# optional for agent:
npx playwright install chromium
export OPENAI_API_KEY=sk-...
```

## 12. How to reproduce 100%

1. Create the directory tree from Section 10.
2. Paste each file from the Appendix below **verbatim** (these are the exact bytes shipped in the project).
3. Run the build/install steps in Section 11.
4. Verify commands from Section 4 behave per Section 5.

---

# Appendix — Full Source (verbatim)


### `package.json`

```json
{
  "name": "testdev",
  "version": "0.1.0",
  "description": "CLI auditor untuk local project, website, dan Solana smart contract",
  "type": "module",
  "bin": { "testdev": "bin/testdev.mjs" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "dev": "tsx src/index.ts"
  },
  "engines": { "node": ">=20" },
  "dependencies": {
    "@clack/prompts": "^0.7.0",
    "@solana/spl-token": "^0.4.6",
    "@solana/web3.js": "^1.95.0",
    "boxen": "^7.1.1",
    "cli-table3": "^0.6.5",
    "commander": "^12.1.0",
    "figlet": "^1.7.0",
    "gradient-string": "^2.0.2",
    "nanospinner": "^1.1.0",
    "picocolors": "^1.0.1",
    "playwright": "^1.45.0",
    "lighthouse": "^12.0.0"
  },
  "devDependencies": {
    "@types/figlet": "^1.5.8",
    "@types/node": "^20.14.0",
    "tsx": "^4.16.0",
    "typescript": "^5.5.0"
  }
}

```


### `tsconfig.json`

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "NodeNext",
    "moduleResolution": "NodeNext",
    "outDir": "dist",
    "rootDir": "src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "declaration": false,
    "resolveJsonModule": true
  },
  "include": ["src"]
}

```


### `.gitignore`

```gitignore
node_modules
dist
.env
*.log

```


### `bin/testdev.mjs`

```js
#!/usr/bin/env node
import "../dist/index.js";

```


### `src/index.ts`

```ts
import { Command } from "commander";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { banner, step } from "./ui/theme.js";
import { renderReport } from "./ui/report.js";
import { auditLocal } from "./audits/local.js";
import { auditWeb } from "./audits/web.js";
import { auditSolana } from "./audits/solana.js";
import { runLocalTests } from "./audits/runLocal.js";
import { agentAudit } from "./audits/agent.js";
import type { AuditResult } from "./core/types.js";

const program = new Command();
program
  .name("testdev")
  .version("0.1.0")
  .option("--json")
  .option("--ci")
  .option("--min-score <n>", "", parseFloat);

async function finalize(result: AuditResult, opts: any) {
  if (opts.json) { console.log(JSON.stringify(result, null, 2)); return; }
  const { score } = renderReport(result);
  if (result.kind === "agent" && Array.isArray(result.meta?.steps) && (result.meta!.steps as string[]).length) {
    console.log(pc.dim("\nAgent steps:"));
    for (const l of result.meta!.steps as string[]) console.log(pc.dim("  " + l));
  }
  const hasBlocker = result.findings.some((f) => f.severity === "critical" || f.severity === "high");
  if ((opts.ci && hasBlocker) || (opts.minScore && score < opts.minScore)) process.exit(1);
}

program.command("local [path]").description("static audit of a local project").action(async (path = ".") => {
  banner();
  const s = step("Auditing local project...");
  const r = await auditLocal(path);
  s.success({ text: "Local audit complete" });
  await finalize(r, program.opts());
});

program.command("web <url>").description("static audit of a website").action(async (url) => {
  banner();
  const s = step(`Auditing ${url}...`);
  const r = await auditWeb(url);
  s.success({ text: "Web audit complete" });
  await finalize(r, program.opts());
});

program
  .command("solana <id>")
  .description("audit a Solana program or SPL token")
  .option("--token")
  .option("--rpc <url>", "custom RPC endpoint (overrides TESTDEV_RPC env var)")
  .action(async (id, o) => {
    banner();
    const s = step("Auditing on-chain...");
    const r = await auditSolana(id, o);
    s.success({ text: "Solana audit complete" });
    await finalize(r, program.opts());
  });

program
  .command("test [path]")
  .description("run the project: install, typecheck, test, build, start + smoke test")
  .option("--port <n>", "port to start the server on", (v) => parseInt(v, 10))
  .action(async (path = ".", o) => {
    banner();
    const s = step("Running project (install \u2192 build \u2192 serve)...");
    const r = await runLocalTests(path, { port: o.port });
    s.success({ text: "Run & test complete" });
    await finalize(r, program.opts());
  });

program
  .command("agent <url>")
  .description("AI-driven exploratory test in a real browser (needs OPENAI_API_KEY)")
  .option("--steps <n>", "max agent steps", (v) => parseInt(v, 10))
  .action(async (url, o) => {
    banner();
    const s = step("AI agent exploring the app...");
    const r = await agentAudit(url, { steps: o.steps });
    s.success({ text: "Agent run complete" });
    await finalize(r, program.opts());
  });

// Interactive mode (no subcommand): loops until the user chooses to exit.
async function runInteractive() {
  banner();
  p.intro(pc.cyan("testdev \u2014 developer auditor"));

  while (true) {
    const kind = await p.select({
      message: "Choose what to do",
      options: [
        { value: "local", label: "\uD83D\uDCC1 Local project (static audit)" },
        { value: "web", label: "\uD83C\uDF10 Website (static audit)" },
        { value: "solana", label: "\u26D3\uFE0F  Solana smart contract" },
        { value: "test", label: "\uD83E\uDDEA Run & smoke-test a local project" },
        { value: "agent", label: "\uD83E\uDD16 AI agent test a website" },
        { value: "exit", label: "\uD83D\uDEAA Exit" },
      ],
    });
    if (p.isCancel(kind) || kind === "exit") break;

    const prompts: Record<string, string> = {
      local: "Enter project path", web: "Enter website URL", solana: "Enter program id / mint address",
      test: "Enter project path", agent: "Enter website URL",
    };
    const target = await p.text({
      message: prompts[kind as string],
      placeholder: kind === "web" || kind === "agent" ? "https://example.com" : kind === "solana" ? "" : "./my-app",
    });
    if (p.isCancel(target)) break;

    let token = false;
    let rpc: string | undefined;
    if (kind === "solana") {
      const asToken = await p.confirm({ message: "Audit this as an SPL token (mint/freeze authority)?", initialValue: false });
      if (p.isCancel(asToken)) break;
      token = asToken === true;
      const rpcInput = await p.text({
        message: "Custom RPC endpoint? (Enter to use TESTDEV_RPC env var / public RPC)",
        placeholder: process.env.TESTDEV_RPC ?? "https://mainnet.helius-rpc.com/?api-key=YOUR_KEY",
        defaultValue: "",
      });
      if (p.isCancel(rpcInput)) break;
      rpc = String(rpcInput).trim() || undefined;
    }

    const s = step("Working...");
    try {
      const r =
        kind === "local" ? await auditLocal(String(target)) :
        kind === "web" ? await auditWeb(String(target)) :
        kind === "solana" ? await auditSolana(String(target), { token, rpc }) :
        kind === "test" ? await runLocalTests(String(target)) :
        await agentAudit(String(target));
      s.success({ text: "Done" });
      renderReport(r);
      if (kind === "agent" && Array.isArray(r.meta?.steps)) {
        console.log(pc.dim("\nAgent steps:"));
        for (const l of r.meta!.steps as string[]) console.log(pc.dim("  " + l));
      }
    } catch (err) {
      s.error({ text: `Failed: ${(err as Error).message}` });
    }

    const again = await p.confirm({ message: "Run another?", initialValue: true });
    if (p.isCancel(again) || again !== true) break;
  }

  p.outro("Thanks for using testdev \uD83D\uDC4B");
}

if (process.argv.length <= 2) {
  runInteractive();
} else {
  program.parse();
}

```


### `src/core/types.ts`

```ts
export type Severity = "critical" | "high" | "medium" | "low" | "pass";

export interface Finding {
  severity: Severity;
  rule: string;        // e.g. "dep/critical"
  message: string;
  fix?: string;        // suggested fix
}

export interface AuditResult {
  target: string;
  kind: "local" | "web" | "solana" | "run" | "agent";
  findings: Finding[];
  meta?: Record<string, unknown>;
}

```


### `src/core/score.ts`

```ts
import type { AuditResult, Severity } from "./types.js";

const WEIGHT: Record<Severity, number> = {
  critical: 25,
  high: 12,
  medium: 5,
  low: 1,
  pass: 0,
};

export function scoreOf(result: AuditResult) {
  const penalty = result.findings.reduce((n, f) => n + WEIGHT[f.severity], 0);
  const score = Math.max(0, 100 - penalty);
  const grade =
    score >= 90 ? "A" : score >= 80 ? "B" : score >= 70 ? "C" : score >= 60 ? "D" : "F";
  const counts = result.findings.reduce<Record<Severity, number>>(
    (acc, f) => ((acc[f.severity] = (acc[f.severity] ?? 0) + 1), acc),
    { critical: 0, high: 0, medium: 0, low: 0, pass: 0 }
  );
  return { score, grade, counts };
}

```


### `src/ui/theme.ts`

```ts
import pc from "picocolors";
import figlet from "figlet";
import gradient from "gradient-string";
import boxen from "boxen";
import { createSpinner } from "nanospinner";
import type { Severity } from "../core/types.js";

export const brand = gradient(["#2dd4bf", "#6366f1", "#a855f7"]);

export function banner(version = "0.1.0") {
  const art = figlet.textSync("testdev", { font: "Slant" });
  console.log(brand(art));
  console.log(pc.dim(`  developer auditor \u2022 v${version}\n`));
}

export const sevIcon: Record<Severity, string> = {
  critical: "\uD83D\uDD34", high: "\uD83D\uDFE0", medium: "\uD83D\uDFE1", low: "\uD83D\uDD35", pass: "\uD83D\uDFE2",
};

export const sevColor: Record<Severity, (s: string) => string> = {
  critical: pc.red, high: (s) => pc.yellow(pc.bold(s)),
  medium: pc.yellow, low: pc.blue, pass: pc.green,
};

export function step(label: string) {
  return createSpinner(label, { color: "cyan" }).start();
}

export function panel(title: string, body: string) {
  console.log(
    boxen(body, {
      title, titleAlignment: "center", padding: 1, margin: 1,
      borderStyle: "round", borderColor: "magenta",
    })
  );
}

```


### `src/ui/report.ts`

```ts
import Table from "cli-table3";
import pc from "picocolors";
import { panel, sevIcon } from "./theme.js";
import { scoreOf } from "../core/score.js";
import type { AuditResult, Severity } from "../core/types.js";

const ORDER: Record<Severity, number> = { critical: 0, high: 1, medium: 2, low: 3, pass: 4 };

export function renderReport(result: AuditResult) {
  const issues = result.findings
    .filter((f) => f.severity !== "pass")
    .sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
  if (issues.length) {
    const table = new Table({
      head: [pc.bold("SEV"), pc.bold("RULE"), pc.bold("MESSAGE"), pc.bold("FIX")],
      wordWrap: true, colWidths: [6, 20, 40, 32],
    });
    for (const f of issues) table.push([sevIcon[f.severity], f.rule, f.message, f.fix ?? ""]);
    console.log(table.toString());
  }
  const { score, grade, counts } = scoreOf(result);
  panel(
    "SCORE",
    `${pc.bold(`${score} / 100`)}   Grade ${grade}\n` +
      `\uD83D\uDD34 ${counts.critical}  \uD83D\uDFE0 ${counts.high}  \uD83D\uDFE1 ${counts.medium}  ` +
      `\uD83D\uDD35 ${counts.low}  \uD83D\uDFE2 ${counts.pass}`
  );
  return { score, grade, counts };
}

```


### `src/utils/exec.ts`

```ts
import { execSync } from "node:child_process";

export function run(cmd: string, cwd?: string): string {
  return execSync(cmd, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();
}

```


### `src/utils/patterns.ts`

```ts
// Common secret-leak patterns. Extend as needed.
export const SECRET_PATTERNS: { rule: string; re: RegExp }[] = [
  { rule: "secret/aws-key", re: /AKIA[0-9A-Z]{16}/ },
  { rule: "secret/private-key", re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
  { rule: "secret/generic-api", re: /(api|secret|token)[_-]?key["'\s:=]+[A-Za-z0-9-_]{20,}/i },
  { rule: "secret/solana-seed", re: /\b([a-z]+\s){11,23}[a-z]+\b/ }, // BIP39-ish, needs further validation
  { rule: "secret/base58-key", re: /\b[1-9A-HJ-NP-Za-km-z]{86,88}\b/ }, // possible base58 private key
];

export function scanForSecrets(text: string) {
  return SECRET_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.rule);
}

```


### `src/audits/local.ts`

```ts
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { execSync } from "node:child_process";
import type { AuditResult, Finding, Severity } from "../core/types.js";
import { scanForSecrets } from "../utils/patterns.js";

function tryExec(cmd: string, cwd: string): string {
  try {
    return execSync(cmd, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();
  } catch (e: any) {
    return e?.stdout ? e.stdout.toString() : "";
  }
}

function walk(dir: string, out: string[] = [], depth = 0): string[] {
  if (depth > 5) return out;
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch { return out; }
  for (const name of entries) {
    if (["node_modules", ".git", "dist", ".next", "build", "coverage"].includes(name)) continue;
    const p = join(dir, name);
    let st;
    try { st = statSync(p); } catch { continue; }
    if (st.isDirectory()) walk(p, out, depth + 1);
    else out.push(p);
  }
  return out;
}

const isSource = (f: string) => /\.(t|j)sx?$/.test(f);

export async function auditLocal(root: string): Promise<AuditResult> {
  const findings: Finding[] = [];
  const add = (severity: Severity, rule: string, message: string, fix?: string) =>
    findings.push({ severity, rule, message, fix });
  const read = (f: string) => { try { return readFileSync(f, "utf8"); } catch { return ""; } };

  let pkg: any = {};
  const pkgPath = join(root, "package.json");
  if (existsSync(pkgPath)) { try { pkg = JSON.parse(read(pkgPath)); } catch {} }
  const deps: Record<string, string> = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  const scripts: Record<string, string> = pkg.scripts ?? {};

  const allFiles = walk(root);
  const sourceFiles = allFiles.filter(isSource);
  const sourceText = sourceFiles.map(read).join("\n");

  // ===================== A. DEPENDENCIES =====================
  try {
    const vuln = JSON.parse(tryExec("npm audit --json", root) || "{}")?.metadata?.vulnerabilities ?? {};
    for (const sev of ["critical", "high", "moderate", "low"]) {
      const n = vuln[sev] ?? 0;
      if (n > 0) add((sev === "moderate" ? "medium" : sev) as Severity, `dep/${sev}`,
        `${n} ${sev} dependency vulnerabilit${n === 1 ? "y" : "ies"}`,
        "run `npm audit fix` / upgrade affected packages");
    }
  } catch {}

  try {
    const out = JSON.parse(tryExec("npm outdated --json", root) || "{}");
    let major = 0, minor = 0;
    for (const name of Object.keys(out)) {
      const o = out[name];
      if (!o?.current || !o?.latest) continue;
      if (String(o.current).split(".")[0] !== String(o.latest).split(".")[0]) major++; else minor++;
    }
    if (major) add("low", "dep/outdated-major", `${major} package(s) a major version behind`, "review breaking changes then upgrade");
    if (minor) add("low", "dep/outdated-minor", `${minor} package(s) behind (minor/patch)`, "run `npm update`");
  } catch {}

  // lightweight unused-dependency detection
  const ignoreUnused = /^(@types\/|eslint|prettier|typescript|tsx|husky|vitest|jest|@testing|@playwright|playwright|tailwindcss|postcss|autoprefixer|lint-staged)/;
  const unused: string[] = [];
  for (const name of Object.keys(pkg.dependencies ?? {})) {
    if (ignoreUnused.test(name)) continue;
    const used = sourceText.includes(`\"${name}`) || sourceText.includes(`'${name}`) || sourceText.includes("`" + name);
    if (!used) unused.push(name);
  }
  if (unused.length) add("low", "dep/unused", `possibly unused dependencies: ${unused.slice(0, 8).join(", ")}${unused.length > 8 ? "\u2026" : ""}`, "remove with `npm rm <pkg>` if truly unused");

  // copyleft license risk among installed deps
  try {
    const nm = join(root, "node_modules");
    if (existsSync(nm)) {
      const risky: string[] = [];
      for (const name of Object.keys(deps)) {
        const lp = join(nm, name, "package.json");
        if (!existsSync(lp)) continue;
        const lic = String(JSON.parse(read(lp) || "{}").license ?? "").toUpperCase();
        if (/AGPL|^GPL|LGPL|SSPL/.test(lic)) risky.push(`${name}`);
      }
      if (risky.length) add("medium", "dep/license-risk", `copyleft license(s): ${risky.slice(0, 5).join(", ")}`, "check compatibility with your distribution");
    }
  } catch {}

  const hasLock = ["package-lock.json", "yarn.lock", "pnpm-lock.yaml"].some((f) => existsSync(join(root, f)));
  if (existsSync(pkgPath) && !hasLock) add("medium", "dep/lockfile", "no lockfile found", "commit a lockfile for reproducible installs");

  // ===================== B. CODE QUALITY =====================
  const tsconfigPath = join(root, "tsconfig.json");
  if (existsSync(tsconfigPath)) {
    const tsn = read(tsconfigPath).replace(/\s/g, "");
    if (!tsn.includes('\"strict\":true')) add("medium", "ts/strict", 'TypeScript \"strict\" is not enabled', 'set \"strict\": true in tsconfig');
    for (const flag of ["noUncheckedIndexedAccess", "noImplicitOverride", "noFallthroughCasesInSwitch"]) {
      if (!tsn.includes(`\"${flag}\":true`)) add("low", "ts/flag", `recommended tsconfig flag \"${flag}\" is off`, `enable \"${flag}\"`);
    }
  }

  const hasEslint = ["eslint.config.js", "eslint.config.mjs", ".eslintrc", ".eslintrc.js", ".eslintrc.cjs", ".eslintrc.json", ".eslintrc.yml"].some((f) => existsSync(join(root, f)));
  if (!hasEslint) add("low", "code/eslint", "no ESLint config found", "add ESLint for consistent quality");

  let big = 0, todos = 0;
  for (const f of sourceFiles) {
    const c = read(f);
    if (c.split("\n").length > 400) big++;
    todos += (c.match(/\b(TODO|FIXME|HACK|XXX)\b/g) ?? []).length;
  }
  if (big) add("low", "code/large-file", `${big} source file(s) over 400 lines`, "split large modules");
  if (todos) add("low", "code/todo", `${todos} TODO/FIXME marker(s) in code`, "track them in your issue tracker");

  try {
    const cyc = detectCycles(sourceFiles, root, read);
    if (cyc) add("medium", "code/circular", `circular import: ${cyc}`, "break the dependency cycle");
  } catch {}

  // ===================== C. SECURITY (DEEP) =====================
  const gi = existsSync(join(root, ".gitignore")) ? read(join(root, ".gitignore")) : "";
  const giLines = gi.split("\n").map((l) => l.trim());
  if (existsSync(join(root, ".env")) && !giLines.some((l) => l === ".env" || l.startsWith(".env"))) {
    add("high", "git/ignore", ".env exists but is not in .gitignore", "add .env to .gitignore");
  }

  for (const file of allFiles) {
    if (!/\.(t|j)sx?$|\.env|\.json|\.ya?ml$/.test(file)) continue;
    for (const rule of scanForSecrets(read(file))) add("critical", rule, `possible secret in ${relative(root, file)}`, "move it to an env file / secret manager");
  }

  try {
    const log = tryExec('git log --all --oneline -- .env ".env.*" "*.pem" "*.key"', root);
    if (log.trim()) add("high", "sec/git-history", ".env / key file appears in git history", "purge with git filter-repo and rotate the secrets");
  } catch {}

  if (/\beval\s*\(/.test(sourceText)) add("high", "sec/eval", "dangerous pattern: eval()", "avoid eval()");
  if (/new\s+Function\s*\(/.test(sourceText)) add("medium", "sec/new-function", "dangerous pattern: new Function()", "avoid new Function()");
  if (sourceText.includes("dangerouslySetInnerHTML")) add("medium", "sec/dangerous-html", "dangerouslySetInnerHTML used", "sanitize HTML before injecting");
  if (/exec(Sync)?\s*\([^)]*\$\{/.test(sourceText)) add("high", "sec/shell-injection", "shell command interpolates a variable", "do not interpolate user input into shell commands");

  const envFiles = allFiles.filter((f) => /\.env(\.|$)/.test(f));
  const envText = envFiles.map(read).join("\n") + "\n" + sourceText;
  const leak = envText.match(/NEXT_PUBLIC_[A-Z0-9_]*(SECRET|PRIVATE|KEY|TOKEN|PASSWORD)[A-Z0-9_]*/g);
  if (leak) add("high", "sec/next-public-leak", `secret-looking NEXT_PUBLIC vars exposed to client: ${[...new Set(leak)].slice(0, 4).join(", ")}`, "rename without NEXT_PUBLIC_ and keep server-side");

  for (const s of ["preinstall", "postinstall"]) {
    if (scripts[s]) add("medium", "sec/lifecycle", `package.json has a ${s} script`, "verify it is trusted (supply-chain risk)");
  }

  // ===================== D. TESTING & CI =====================
  const testDeps = ["jest", "vitest", "mocha", "@playwright/test", "ava"];
  const hasTest = testDeps.some((d) => d in deps) || /from ['\"]node:test['\"]/.test(sourceText);
  if (!hasTest) add("medium", "test/none", "no test framework detected", "add Vitest/Jest and write tests");
  const hasCI = existsSync(join(root, ".github", "workflows")) || existsSync(join(root, ".gitlab-ci.yml")) || existsSync(join(root, ".circleci"));
  if (!hasCI) add("low", "ci/none", "no CI workflow found", "add a CI pipeline (e.g. GitHub Actions)");
  const hasHusky = existsSync(join(root, ".husky")) || JSON.stringify(scripts).includes("husky");
  if (!hasHusky) add("low", "ci/hooks", "no git pre-commit hooks (husky)", "add husky + lint-staged");

  // ===================== E. HYGIENE & NEXT.JS =====================
  const metaChecks: Array<[string[], string, string]> = [
    [["LICENSE", "LICENSE.md"], "meta/license", "LICENSE file missing"],
    [["README.md"], "meta/readme", "README.md missing"],
    [["CHANGELOG.md"], "meta/changelog", "CHANGELOG.md missing"],
    [["SECURITY.md"], "meta/security", "SECURITY.md missing"],
    [[".editorconfig"], "meta/editorconfig", ".editorconfig missing"],
  ];
  for (const [files, rule, msg] of metaChecks) {
    if (!files.some((f) => existsSync(join(root, f)))) add("low", rule, msg);
  }
  if (!existsSync(join(root, ".nvmrc")) && !pkg.engines?.node) add("low", "meta/node-version", "Node version not pinned (.nvmrc / engines.node)", "pin the Node version");
  for (const must of ["node_modules", ".env", "dist"]) {
    if (gi && !giLines.some((l) => l.includes(must))) add("low", "git/ignore-missing", `.gitignore does not list ${must}`, `add ${must} to .gitignore`);
  }
  if ("next" in deps) {
    const hasNextConfig = ["next.config.js", "next.config.mjs", "next.config.ts"].some((f) => existsSync(join(root, f)));
    if (!hasNextConfig) add("low", "next/config", "no next.config found", "add next.config for explicit configuration");
  }

  return { target: root, kind: "local", findings, meta: { fileCount: allFiles.length, depCount: Object.keys(deps).length } };
}

// ---- simple relative-import cycle detector ----
function detectCycles(files: string[], root: string, read: (f: string) => string): string | null {
  const norm = (p: string) => p.replace(/\\/g, "/");
  const exts = [".ts", ".tsx", ".js", ".jsx", ".mjs"];
  const fset = new Set(files.map(norm));
  const resolve = (from: string, spec: string): string | null => {
    if (!spec.startsWith(".")) return null;
    const base = norm(join(from, "..", spec));
    for (const e of exts) if (fset.has(base + e)) return base + e;
    for (const e of exts) if (fset.has(base + "/index" + e)) return base + "/index" + e;
    return fset.has(base) ? base : null;
  };
  const graph = new Map<string, string[]>();
  for (const f of files) {
    const nf = norm(f);
    const specs = [...read(f).matchAll(/(?:import|export)[^'\"]*from\s*['\"]([^'\"]+)['\"]/g)].map((m) => m[1]);
    graph.set(nf, specs.map((s) => resolve(nf, s)).filter((x): x is string => !!x));
  }
  const state = new Map<string, number>();
  const stack: string[] = [];
  let cycle: string | null = null;
  const rootN = norm(root) + "/";
  const dfs = (n: string) => {
    if (cycle) return;
    state.set(n, 0); stack.push(n);
    for (const m of graph.get(n) ?? []) {
      if (cycle) return;
      if (state.get(m) === 0) {
        const i = stack.indexOf(m);
        cycle = stack.slice(i).concat(m).map((p) => p.replace(rootN, "")).join(" \u2192 ");
        return;
      }
      if (state.get(m) === undefined) dfs(m);
    }
    stack.pop(); state.set(n, 1);
  };
  for (const f of fset) { if (state.get(f) === undefined) dfs(f); if (cycle) break; }
  return cycle;
}

```


### `src/audits/web.ts`

```ts
import type { AuditResult, Finding } from "../core/types.js";

const SECURITY_HEADERS = [
  "strict-transport-security",
  "content-security-policy",
  "x-frame-options",
  "x-content-type-options",
  "referrer-policy",
];

export async function auditWeb(url: string): Promise<AuditResult> {
  const findings: Finding[] = [];

  // 1) security headers + SSL
  const res = await fetch(url, { redirect: "follow" });
  if (!url.startsWith("https://")) findings.push({
    severity: "high", rule: "web/ssl", message: "not using HTTPS", fix: "enable TLS / redirect to https",
  });
  for (const h of SECURITY_HEADERS) {
    if (!res.headers.get(h)) findings.push({
      severity: "medium", rule: `web/header`, message: `${h} header missing`, fix: `set the ${h} header`,
    });
  }

  // 2) basic SEO meta
  const html = await res.text();
  if (!/<title>[^<]+<\/title>/i.test(html)) findings.push({ severity: "medium", rule: "seo/title", message: "<title> tag empty or missing" });
  if (!/name=["']description["']/i.test(html)) findings.push({ severity: "low", rule: "seo/description", message: "meta description missing" });
  if (!/property=["']og:image["']/i.test(html)) findings.push({ severity: "low", rule: "seo/og", message: "Open Graph image missing" });

  // 3) robots & sitemap
  const origin = new URL(url).origin;
  const robots = await fetch(`${origin}/robots.txt`).then((r) => r.ok).catch(() => false);
  if (!robots) findings.push({ severity: "low", rule: "seo/robots", message: "robots.txt not found" });

  // 4) (optional) Lighthouse score via playwright + lighthouse
  // performance < 0.5 => high, < 0.9 => medium, etc.

  return { target: url, kind: "web", findings };
}

```


### `src/audits/solana.ts`

```ts
import { Connection, PublicKey, clusterApiUrl } from "@solana/web3.js";
import { getMint } from "@solana/spl-token";
import type { AuditResult, Finding } from "../core/types.js";

const BPF_UPGRADEABLE = new PublicKey("BPFLoaderUpgradeab1e11111111111111111111111");

// Resolve the RPC endpoint with this priority:
//   1. explicit --rpc flag / opts.rpc
//   2. TESTDEV_RPC env var
//   3. SOLANA_RPC_URL env var
//   4. public mainnet-beta (rate-limited)
export function resolveRpc(rpc?: string): string {
  return (
    rpc ||
    process.env.TESTDEV_RPC ||
    process.env.SOLANA_RPC_URL ||
    clusterApiUrl("mainnet-beta")
  );
}

export async function auditSolana(
  id: string,
  opts: { token?: boolean; rpc?: string } = {}
): Promise<AuditResult> {
  const findings: Finding[] = [];
  const conn = new Connection(resolveRpc(opts.rpc), "confirmed");
  const pubkey = new PublicKey(id);

  if (opts.token) {
    // === SPL token / mint audit ===
    const mint = await getMint(conn, pubkey);
    if (mint.mintAuthority) findings.push({
      severity: "high", rule: "token/mint-authority",
      message: "mint authority is still active (supply can be increased)",
      fix: "revoke mint authority once supply is final",
    });
    if (mint.freezeAuthority) findings.push({
      severity: "high", rule: "token/freeze-authority",
      message: "freeze authority is active (accounts can be frozen)",
      fix: "revoke freeze authority if not needed",
    });
    findings.push({ severity: "pass", rule: "token/supply", message: `supply ${mint.supply}` });
    return { target: id, kind: "solana", findings, meta: { decimals: mint.decimals } };
  }

  // === program audit ===
  const acc = await conn.getAccountInfo(pubkey);
  if (!acc) return { target: id, kind: "solana", findings: [{ severity: "critical", rule: "program/not-found", message: "account not found" }] };

  if (!acc.executable) findings.push({ severity: "medium", rule: "program/not-executable", message: "account is not an executable program" });

  if (acc.owner.equals(BPF_UPGRADEABLE)) {
    // upgradeable program: check upgrade authority
    const [programData] = PublicKey.findProgramAddressSync([pubkey.toBuffer()], BPF_UPGRADEABLE);
    const pd = await conn.getAccountInfo(programData);
    // offset 13 = whether an upgrade authority is present (1 byte) followed by a 32-byte pubkey
    const hasAuthority = pd?.data?.[12] === 1;
    findings.push(
      hasAuthority
        ? { severity: "medium", rule: "program/upgradeable", message: "program is still upgradeable (upgrade authority active)", fix: "set authority to null / a multisig for immutability" }
        : { severity: "pass", rule: "program/immutable", message: "program is immutable (authority revoked)" }
    );
  } else {
    findings.push({ severity: "pass", rule: "program/loader", message: "non-upgradeable program loader" });
  }

  return { target: id, kind: "solana", findings, meta: { lamports: acc.lamports, owner: acc.owner.toBase58() } };
}

```


### `src/audits/runLocal.ts`

```ts
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync, spawn } from "node:child_process";
import type { AuditResult, Finding } from "../core/types.js";

function detectPM(root: string): { pm: string; install: string } {
  if (existsSync(join(root, "pnpm-lock.yaml"))) return { pm: "pnpm", install: "pnpm install" };
  if (existsSync(join(root, "yarn.lock"))) return { pm: "yarn", install: "yarn install" };
  return { pm: "npm", install: "npm install" };
}

function runStep(cmd: string, cwd: string, timeoutMs = 300000): { ok: boolean; out: string } {
  try {
    const out = execSync(cmd, { cwd, stdio: ["ignore", "pipe", "pipe"], timeout: timeoutMs }).toString();
    return { ok: true, out };
  } catch (e: any) {
    return { ok: false, out: (e?.stdout?.toString?.() || "") + (e?.stderr?.toString?.() || e?.message || "") };
  }
}

const tail = (s: string, n = 4) => s.split("\n").filter(Boolean).slice(-n).join(" ").slice(0, 160);

async function waitForPort(port: number, timeoutMs = 60000): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    try { await fetch(`http://localhost:${port}/`); return true; } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

function discoverRoutes(root: string): string[] {
  const routes = new Set<string>(["/"]);
  const appDir = ["app", "src/app"].map((d) => join(root, d)).find(existsSync);
  if (appDir) {
    const walk = (dir: string, base: string) => {
      for (const name of readdirSync(dir)) {
        const pth = join(dir, name);
        if (!statSync(pth).isDirectory()) continue;
        if (name.startsWith("(") || name.startsWith("_") || name.startsWith("@")) { walk(pth, base); continue; }
        if (name.startsWith("[")) continue; // dynamic route, skip
        const route = base + "/" + name;
        if (["page.tsx", "page.ts", "page.jsx", "page.js"].some((f) => existsSync(join(pth, f)))) routes.add(route);
        walk(pth, route);
      }
    };
    walk(appDir, "");
  }
  const pagesDir = ["pages", "src/pages"].map((d) => join(root, d)).find(existsSync);
  if (pagesDir) {
    const walk = (dir: string, base: string) => {
      for (const name of readdirSync(dir)) {
        const pth = join(dir, name);
        if (statSync(pth).isDirectory()) { walk(pth, base + "/" + name); continue; }
        if (!/\.(t|j)sx?$/.test(name)) continue;
        if (name.startsWith("_") || name.startsWith("[") || base.includes("api")) continue;
        const r = (base + "/" + name.replace(/\.(t|j)sx?$/, "")).replace(/\/index$/, "");
        routes.add(r || "/");
      }
    };
    walk(pagesDir, "");
  }
  return [...routes].slice(0, 15);
}

export async function runLocalTests(root: string, opts: { port?: number } = {}): Promise<AuditResult> {
  const findings: Finding[] = [];
  let pkg: any = {};
  try { pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8")); } catch {}
  const scripts: Record<string, string> = pkg.scripts ?? {};
  const { pm, install } = detectPM(root);

  // 1) install
  const inst = runStep(install, root, 600000);
  findings.push(inst.ok
    ? { severity: "pass", rule: "run/install", message: `dependencies installed (${pm})` }
    : { severity: "critical", rule: "run/install", message: "install failed", fix: tail(inst.out) });
  if (!inst.ok) return { target: root, kind: "run", findings };

  // 2) typecheck
  if (existsSync(join(root, "tsconfig.json"))) {
    const tc = runStep(`${pm === "npm" ? "npx" : pm} tsc --noEmit`, root);
    const errs = (tc.out.match(/error TS\d+/g) || []).length;
    findings.push(tc.ok
      ? { severity: "pass", rule: "run/typecheck", message: "typecheck passed" }
      : { severity: "high", rule: "run/typecheck", message: `${errs || "some"} TypeScript error(s)`, fix: tail(tc.out) });
  }

  // 3) test suite
  if (scripts.test && !/no test specified/.test(scripts.test)) {
    const t = runStep(`${pm} test`, root, 300000);
    findings.push(t.ok
      ? { severity: "pass", rule: "run/tests", message: "test suite passed" }
      : { severity: "high", rule: "run/tests", message: "test suite failed", fix: tail(t.out) });
  } else {
    findings.push({ severity: "medium", rule: "run/tests", message: "no test script defined", fix: "add a test script + tests" });
  }

  // 4) build
  if (scripts.build) {
    const b = runStep(`${pm} run build`, root, 600000);
    findings.push(b.ok
      ? { severity: "pass", rule: "run/build", message: "build succeeded" }
      : { severity: "critical", rule: "run/build", message: "build failed", fix: tail(b.out) });
  }

  // 5) start server + smoke test routes
  const startScript = scripts.start ? "start" : scripts.dev ? "dev" : null;
  if (startScript) {
    const port = opts.port ?? 3000;
    const child = spawn(pm, ["run", startScript], { cwd: root, stdio: "ignore", detached: true, env: { ...process.env, PORT: String(port) } });
    try {
      const up = await waitForPort(port, 60000);
      if (!up) {
        findings.push({ severity: "high", rule: "run/server", message: `server did not start on :${port}`, fix: "check the start/dev script and PORT" });
      } else {
        findings.push({ severity: "pass", rule: "run/server", message: `server is up on :${port}` });
        for (const route of discoverRoutes(root)) {
          try {
            const r = await fetch(`http://localhost:${port}${route}`);
            findings.push(r.status < 400
              ? { severity: "pass", rule: "smoke/route", message: `${route} \u2192 ${r.status}` }
              : { severity: r.status >= 500 ? "high" : "medium", rule: "smoke/route", message: `${route} \u2192 ${r.status}`, fix: "this route returns an error" });
          } catch (e: any) {
            findings.push({ severity: "high", rule: "smoke/route", message: `${route} \u2192 request failed`, fix: String(e?.message).slice(0, 80) });
          }
        }
      }
    } finally {
      try { if (child.pid) process.kill(-child.pid, "SIGKILL"); } catch { try { child.kill("SIGKILL"); } catch {} }
    }
  }

  return { target: root, kind: "run", findings, meta: { pm } };
}

```


### `src/audits/agent.ts`

```ts
import { chromium, type Page } from "playwright";
import type { AuditResult, Finding } from "../core/types.js";

type LlmAction = {
  action: "click" | "fill" | "goto" | "done";
  index?: number;
  value?: string;
  url?: string;
  reason?: string;
};

async function callLlm(
  messages: Array<{ role: string; content: string }>,
  cfg: { apiKey: string; baseUrl: string; model: string }
): Promise<LlmAction> {
  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${cfg.apiKey}` },
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0,
      response_format: { type: "json_object" },
      messages,
    }),
  });
  if (!res.ok) throw new Error(`LLM ${res.status}: ${(await res.text()).slice(0, 160)}`);
  const data: any = await res.json();
  const content = data?.choices?.[0]?.message?.content ?? "{}";
  return JSON.parse(content) as LlmAction;
}

async function snapshot(page: Page) {
  return await page.evaluate(() => {
    const sel = "a,button,input,select,textarea,[role=button],[role=link]";
    const els = Array.from(document.querySelectorAll(sel)) as HTMLElement[];
    const items: Array<{ i: number; tag: string; type: string; text: string }> = [];
    let i = 0;
    for (const el of els) {
      const style = window.getComputedStyle(el);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) continue;
      el.setAttribute("data-td-idx", String(i));
      const anyEl = el as any;
      const text = (el.innerText || anyEl.placeholder || anyEl.name || el.getAttribute("aria-label") || "").trim().slice(0, 60);
      items.push({ i, tag: el.tagName.toLowerCase(), type: anyEl.type || "", text });
      i++;
      if (i > 60) break;
    }
    return { url: location.href, title: document.title, items };
  });
}

const SYSTEM =
  'You are an autonomous QA agent testing a web app in a real browser. ' +
  'Each turn you receive the visible interactive elements with an index. ' +
  'Choose ONE action that exercises a real user feature (navigation, forms, search, etc.). ' +
  'NEVER perform destructive or irreversible actions (logout, delete, pay, external links). ' +
  'Respond ONLY with JSON: {"action":"click|fill|goto|done","index":number,"value":"string","url":"string","reason":"string"}. ' +
  'Use "fill" with safe dummy data before submitting a form. Use "done" once the main features have been exercised.';

export async function agentAudit(url: string, opts: { steps?: number } = {}): Promise<AuditResult> {
  const apiKey = process.env.OPENAI_API_KEY || process.env.TESTDEV_LLM_KEY || "";
  const baseUrl = process.env.OPENAI_BASE_URL || "https://api.openai.com/v1";
  const model = process.env.TESTDEV_MODEL || "gpt-4o-mini";
  const findings: Finding[] = [];

  if (!apiKey) {
    return {
      target: url, kind: "agent",
      findings: [{ severity: "critical", rule: "agent/no-key", message: "no LLM API key found", fix: "export OPENAI_API_KEY=sk-... (optionally OPENAI_BASE_URL / TESTDEV_MODEL)" }],
    };
  }

  const maxSteps = opts.steps ?? 12;
  const consoleErrors: string[] = [];
  const failedReq: string[] = [];
  const log: string[] = [];

  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text().slice(0, 200)); });
  page.on("pageerror", (e) => consoleErrors.push(String(e).slice(0, 200)));
  page.on("response", (r) => { if (r.status() >= 400) failedReq.push(`${r.status()} ${r.url().slice(0, 120)}`); });

  try {
    await page.goto(url, { waitUntil: "networkidle", timeout: 30000 });
    for (let stepN = 0; stepN < maxSteps; stepN++) {
      const snap = await snapshot(page);
      const elementList = snap.items.map((it) => `[${it.i}] <${it.tag}${it.type ? ":" + it.type : ""}> ${it.text}`).join("\n");
      const user = {
        role: "user",
        content:
          `STEP ${stepN + 1}/${maxSteps}\nURL: ${snap.url}\nTITLE: ${snap.title}\nELEMENTS:\n${elementList}\n` +
          `Recent console errors: ${consoleErrors.slice(-3).join(" | ") || "none"}`,
      };
      let act: LlmAction;
      try {
        act = await callLlm([{ role: "system", content: SYSTEM }, user], { apiKey, baseUrl, model });
      } catch (e: any) {
        findings.push({ severity: "high", rule: "agent/llm-error", message: `LLM call failed: ${e?.message}` });
        break;
      }
      log.push(`${stepN + 1}. ${act.action} ${act.index ?? ""} ${act.value ?? act.url ?? ""} \u2014 ${act.reason ?? ""}`.trim());
      if (act.action === "done") break;
      try {
        if (act.action === "click" && act.index != null) await page.click(`[data-td-idx="${act.index}"]`, { timeout: 8000 });
        else if (act.action === "fill" && act.index != null) await page.fill(`[data-td-idx="${act.index}"]`, act.value ?? "test");
        else if (act.action === "goto" && act.url) await page.goto(act.url, { waitUntil: "networkidle", timeout: 30000 });
        await page.waitForTimeout(1200);
      } catch (e: any) {
        findings.push({ severity: "medium", rule: "agent/action-failed", message: `step ${stepN + 1} ${act.action} failed: ${String(e?.message).slice(0, 100)}` });
      }
    }
  } catch (e: any) {
    findings.push({ severity: "high", rule: "agent/nav", message: `navigation failed: ${e?.message}` });
  } finally {
    await browser.close();
  }

  for (const ce of [...new Set(consoleErrors)].slice(0, 10)) findings.push({ severity: "medium", rule: "runtime/console-error", message: ce });
  for (const fr of [...new Set(failedReq)].slice(0, 10)) findings.push({ severity: "high", rule: "runtime/failed-request", message: fr, fix: "fix the failing endpoint/asset" });
  if (!findings.length) findings.push({ severity: "pass", rule: "agent/clean", message: "no runtime errors during exploration" });

  return { target: url, kind: "agent", findings, meta: { steps: log, model, stepsTaken: log.length } };
}

```
