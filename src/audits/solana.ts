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
    // UpgradeableLoaderState::Program stores its ProgramData address after the 4-byte enum tag.
    const programData = new PublicKey(acc.data.subarray(4, 36));
    const pd = await conn.getAccountInfo(programData);
    // ProgramData layout: 4-byte tag, 8-byte slot, then Option<Pubkey>.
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
