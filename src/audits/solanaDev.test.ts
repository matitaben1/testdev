import assert from "node:assert/strict";
import test from "node:test";
import { diagnoseSolanaLogs } from "./solanaDev.js";

test("diagnoses Anchor PDA constraint errors", () => {
  const result = diagnoseSolanaLogs([
    "Program log: AnchorError caused by account: vault. Error Code: ConstraintSeeds. Error Number: 2003.",
  ]);
  assert.equal(result[0]?.message, "Anchor error 2003 (ConstraintSeeds)");
  assert.match(result[0]?.fix ?? "", /PDA/i);
});

test("converts hexadecimal custom program errors", () => {
  const result = diagnoseSolanaLogs(["Program failed: custom program error: 0x1771"]);
  assert.equal(result[0]?.message, "custom program error 6001");
  assert.match(result[0]?.fix ?? "", /item 1/);
});

test("diagnoses common runtime failures", () => {
  const result = diagnoseSolanaLogs(["Program log: ComputationalBudgetExceeded", "Program log: insufficient funds"]);
  assert.ok(result.some((item) => /compute budget/.test(item.message)));
  assert.ok(result.some((item) => /insufficient funds/.test(item.message)));
});
