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

