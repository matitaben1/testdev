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

