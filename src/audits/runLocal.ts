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

