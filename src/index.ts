import { Command } from "commander";
import * as p from "@clack/prompts";
import pc from "picocolors";
import { banner, step } from "./ui/theme.js";
import { renderReport } from "./ui/report.js";
import { auditLocal } from "./audits/local.js";
import { auditWeb } from "./audits/web.js";
import { auditSolana } from "./audits/solana.js";
import { debugSolanaTransaction, inspectSolanaAccount } from "./audits/solanaDev.js";
import { runLocalTests } from "./audits/runLocal.js";
import { agentAudit } from "./audits/agent.js";
import { scoreOf } from "./core/score.js";
import type { AuditResult } from "./core/types.js";

const program = new Command();
program
  .name("testdev")
  .version("0.1.0")
  .option("--json")
  .option("--ci")
  .option("--min-score <n>", "", parseFloat);

async function finalize(result: AuditResult, opts: any) {
  const { score } = scoreOf(result);
  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    renderReport(result);
  }
  if (!opts.json && result.kind === "agent" && Array.isArray(result.meta?.steps) && (result.meta!.steps as string[]).length) {
    console.log(pc.dim("\nAgent steps:"));
    for (const l of result.meta!.steps as string[]) console.log(pc.dim("  " + l));
  }
  if (!opts.json && result.kind === "solana" && result.meta) renderSolanaDetails(result);
  const hasBlocker = result.findings.some((f) => f.severity === "critical" || f.severity === "high");
  if ((opts.ci && hasBlocker) || (opts.minScore != null && score < opts.minScore)) process.exitCode = 1;
}

function renderSolanaDetails(result: AuditResult) {
  const meta = result.meta ?? {};
  const details = [
    ["Owner", meta.ownerName ? `${meta.ownerName} (${meta.owner})` : meta.owner],
    ["Balance", meta.sol != null ? `${meta.sol} SOL (${meta.lamports} lamports)` : undefined],
    ["Data", meta.dataLength != null ? `${meta.dataLength} bytes` : undefined],
    ["Executable", meta.executable],
    ["Slot", meta.slot],
    ["Fee", meta.feeLamports != null ? `${meta.feeLamports} lamports` : undefined],
    ["Compute", meta.computeUnitsConsumed != null ? `${meta.computeUnitsConsumed} CU` : undefined],
    ["Instructions", meta.instructionCount],
  ].filter((entry) => entry[1] !== undefined && entry[1] !== null);
  if (details.length) {
    console.log(pc.dim("\nSolana details:"));
    for (const [label, value] of details) console.log(pc.dim(`  ${label}: ${value}`));
  }
  if (Array.isArray(meta.logs) && meta.logs.length) {
    console.log(pc.dim("\nProgram logs:"));
    for (const line of (meta.logs as string[]).slice(-20)) console.log(pc.dim(`  ${line}`));
  }
}

async function runCommand(
  message: string,
  success: string,
  audit: () => Promise<AuditResult>
) {
  const opts = program.opts();
  if (opts.json) return finalize(await audit(), opts);
  banner();
  const s = step(message);
  const result = await audit();
  s.success({ text: success });
  return finalize(result, opts);
}

program.command("local [path]").description("static audit of a local project").action(async (path = ".") => {
  await runCommand("Auditing local project...", "Local audit complete", () => auditLocal(path));
});

program.command("web <url>").description("static audit of a website").action(async (url) => {
  await runCommand(`Auditing ${url}...`, "Web audit complete", () => auditWeb(url));
});

program
  .command("solana <id>")
  .description("audit a Solana program or SPL token")
  .option("--token")
  .option("--rpc <url>", "custom RPC endpoint (overrides TESTDEV_RPC env var)")
  .action(async (id, o) => {
    await runCommand("Auditing on-chain...", "Solana audit complete", () => auditSolana(id, o));
  });

program
  .command("account <address>")
  .description("inspect a Solana account, owner, balance, and data size")
  .option("--rpc <url>", "custom RPC endpoint")
  .action(async (address, o) => {
    await runCommand("Inspecting Solana account...", "Account inspection complete", () => inspectSolanaAccount(address, o.rpc));
  });

program
  .command("tx <signature>")
  .description("debug a Solana transaction from its logs and metadata")
  .option("--rpc <url>", "custom RPC endpoint")
  .action(async (signature, o) => {
    await runCommand("Analyzing Solana transaction...", "Transaction analysis complete", () => debugSolanaTransaction(signature, o.rpc));
  });

program
  .command("test [path]")
  .description("run the project: install, typecheck, test, build, start + smoke test")
  .option("--port <n>", "port to start the server on", (v) => parseInt(v, 10))
  .action(async (path = ".", o) => {
    await runCommand("Running project (install \u2192 build \u2192 serve)...", "Run & test complete", () =>
      runLocalTests(path, { port: o.port })
    );
  });

program
  .command("agent <url>")
  .description("AI-driven exploratory test in a real browser (needs OPENAI_API_KEY)")
  .option("--steps <n>", "max agent steps", (v) => parseInt(v, 10))
  .action(async (url, o) => {
    await runCommand("AI agent exploring the app...", "Agent run complete", () =>
      agentAudit(url, { steps: o.steps })
    );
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
        { value: "account", label: "\uD83D\uDD0E Inspect Solana account" },
        { value: "tx", label: "\uD83E\uDDEA Debug Solana transaction" },
        { value: "test", label: "\uD83E\uDDEA Run & smoke-test a local project" },
        { value: "agent", label: "\uD83E\uDD16 AI agent test a website" },
        { value: "exit", label: "\uD83D\uDEAA Exit" },
      ],
    });
    if (p.isCancel(kind) || kind === "exit") break;

    const prompts: Record<string, string> = {
      local: "Enter project path", web: "Enter website URL", solana: "Enter program id / mint address",
      account: "Enter account address", tx: "Enter transaction signature",
      test: "Enter project path", agent: "Enter website URL",
    };
    const target = await p.text({
      message: prompts[kind as string],
      placeholder:
        kind === "web" || kind === "agent" ? "https://example.com" :
        kind === "local" || kind === "test" ? "./my-app" : "",
    });
    if (p.isCancel(target)) break;

    let token = false;
    let rpc: string | undefined;
    if (kind === "solana") {
      const asToken = await p.confirm({ message: "Audit this as an SPL token (mint/freeze authority)?", initialValue: false });
      if (p.isCancel(asToken)) break;
      token = asToken === true;
    }
    if (kind === "solana" || kind === "account" || kind === "tx") {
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
        kind === "account" ? await inspectSolanaAccount(String(target), rpc) :
        kind === "tx" ? await debugSolanaTransaction(String(target), rpc) :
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
