import pc from "picocolors";
import figlet from "figlet";
// gradient-string does not publish TypeScript declarations.
// @ts-expect-error untyped dependency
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
