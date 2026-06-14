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

