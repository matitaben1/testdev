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

