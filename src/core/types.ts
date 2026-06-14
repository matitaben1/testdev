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

