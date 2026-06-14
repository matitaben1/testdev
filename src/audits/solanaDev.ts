import { Connection, LAMPORTS_PER_SOL, PublicKey } from "@solana/web3.js";
import type { AuditResult, Finding } from "../core/types.js";
import { resolveRpc } from "./solana.js";

const KNOWN_OWNERS: Record<string, string> = {
  "11111111111111111111111111111111": "System Program",
  TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA: "SPL Token Program",
  TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb: "Token-2022 Program",
  BPFLoaderUpgradeab1e11111111111111111111111: "Upgradeable BPF Loader",
};

type Diagnosis = { message: string; fix?: string };

export function diagnoseSolanaLogs(logs: string[]): Diagnosis[] {
  const joined = logs.join("\n");
  const diagnoses: Diagnosis[] = [];
  const add = (message: string, fix?: string) => {
    if (!diagnoses.some((item) => item.message === message)) diagnoses.push({ message, fix });
  };

  const anchor = joined.match(/Error Code:\s*([^\.]+)\.\s*Error Number:\s*(\d+)/i);
  if (anchor) add(`Anchor error ${anchor[2]} (${anchor[1].trim()})`, anchorFix(Number(anchor[2])));

  const custom = joined.match(/custom program error:\s*(0x[0-9a-f]+|\d+)/i);
  if (custom) {
    const code = custom[1].startsWith("0x") ? parseInt(custom[1], 16) : Number(custom[1]);
    add(`custom program error ${code}`, code >= 6000 ? `check item ${code - 6000} in the program #[error_code] enum` : systemErrorFix(code));
  }

  if (/ConstraintSeeds|seeds constraint/i.test(joined)) add("PDA seeds do not match", "derive the PDA with the exact same seeds, order, program id, and bump as the program");
  if (/MissingRequiredSignature|signature verification failed|ConstraintSigner/i.test(joined)) add("a required signer is missing", "include the signer keypair and mark the account as a signer in the client and program");
  if (/BlockhashNotFound|TransactionExpiredBlockheightExceeded/i.test(joined)) add("the recent blockhash expired", "fetch a fresh blockhash immediately before signing and sending");
  if (/AccountNotInitialized|AccountNotFound/i.test(joined)) add("an account is not initialized", "create the account first or verify the expected PDA/ATA address");
  if (/AccountOwnedByWrongProgram|ConstraintOwner/i.test(joined)) add("an account has the wrong owner", "verify the supplied account and use the correct Token or Token-2022 program");
  if (/ComputationalBudgetExceeded|ProgramFailedToComplete/i.test(joined)) add("the transaction may have exceeded its compute budget", "simulate first, then add an appropriate ComputeBudgetProgram unit limit");
  if (/insufficient funds|InsufficientFunds/i.test(joined)) add("insufficient funds", "check SOL for fees/rent and token balances before building the transaction");
  if (/AccountDataTooSmall/i.test(joined)) add("account data is too small", "recalculate allocated space, including the discriminator and variable-length prefixes");

  return diagnoses;
}

function anchorFix(code: number): string | undefined {
  const fixes: Record<number, string> = {
    2000: "mark the modified account with #[account(mut)]",
    2001: "verify the has_one relationship and supplied authority account",
    2003: "derive the PDA with identical seeds, order, program id, and bump",
    2006: "pass an account owned by the expected program",
    2012: "initialize the account before using it",
    3012: "initialize the account before using it",
  };
  return fixes[code] ?? (code >= 6000 ? `check item ${code - 6000} in the program #[error_code] enum` : undefined);
}

function systemErrorFix(code: number): string | undefined {
  return {
    1: "fund the payer/account with enough SOL",
    2: "verify the account type and deserialize it with the matching layout",
    3: "allocate more account data space",
    4: "fund the account to the rent-exempt minimum",
  }[code];
}

export async function inspectSolanaAccount(address: string, rpc?: string): Promise<AuditResult> {
  let pubkey: PublicKey;
  try {
    pubkey = new PublicKey(address);
  } catch {
    return { target: address, kind: "solana", findings: [{ severity: "critical", rule: "account/invalid-address", message: "invalid Solana address" }] };
  }

  const connection = new Connection(resolveRpc(rpc), "confirmed");
  let info;
  try {
    info = await connection.getAccountInfo(pubkey, "confirmed");
  } catch (error) {
    return { target: address, kind: "solana", findings: [{ severity: "critical", rule: "rpc/error", message: rpcErrorMessage(error), fix: "check the RPC URL, cluster, rate limit, and network connection" }] };
  }
  if (!info) return { target: address, kind: "solana", findings: [{ severity: "critical", rule: "account/not-found", message: "account not found" }] };

  const owner = info.owner.toBase58();
  const ownerName = KNOWN_OWNERS[owner];
  const findings: Finding[] = [
    { severity: "pass", rule: "account/exists", message: "account exists" },
    { severity: "pass", rule: "account/owner", message: ownerName ? `${ownerName} (${owner})` : owner },
  ];
  if (info.lamports === 0) findings.push({ severity: "medium", rule: "account/balance", message: "account has zero lamports" });
  if (info.data.length === 0 && !info.executable) findings.push({ severity: "low", rule: "account/data", message: "account has no data" });

  return {
    target: address,
    kind: "solana",
    findings,
    meta: {
      owner,
      ownerName: ownerName ?? null,
      lamports: info.lamports,
      sol: info.lamports / LAMPORTS_PER_SOL,
      dataLength: info.data.length,
      executable: info.executable,
      rentEpoch: info.rentEpoch,
    },
  };
}

export async function debugSolanaTransaction(signature: string, rpc?: string): Promise<AuditResult> {
  const connection = new Connection(resolveRpc(rpc), "confirmed");
  let tx;
  try {
    tx = await connection.getParsedTransaction(signature, { commitment: "confirmed", maxSupportedTransactionVersion: 0 });
  } catch (error) {
    return { target: signature, kind: "solana", findings: [{ severity: "critical", rule: "rpc/error", message: rpcErrorMessage(error), fix: "check the signature, cluster, RPC URL, and transaction version" }] };
  }
  if (!tx) return { target: signature, kind: "solana", findings: [{ severity: "critical", rule: "tx/not-found", message: "transaction not found at confirmed commitment", fix: "verify the signature, cluster, and RPC endpoint" }] };

  const logs = tx.meta?.logMessages ?? [];
  const failedProgram = [...logs].reverse().map((line) => line.match(/^Program (\w+) failed:/)?.[1]).find(Boolean);
  const diagnoses = diagnoseSolanaLogs(logs);
  const findings: Finding[] = [];

  if (tx.meta?.err) {
    findings.push({ severity: "high", rule: "tx/failed", message: JSON.stringify(tx.meta.err), fix: "use the diagnosis and program logs below to fix the failing instruction" });
    for (const diagnosis of diagnoses) findings.push({ severity: "high", rule: "tx/diagnosis", message: diagnosis.message, fix: diagnosis.fix });
  } else {
    findings.push({ severity: "pass", rule: "tx/success", message: "transaction succeeded" });
  }

  if (failedProgram) findings.push({ severity: "medium", rule: "tx/failing-program", message: failedProgram });

  return {
    target: signature,
    kind: "solana",
    findings,
    meta: {
      slot: tx.slot,
      blockTime: tx.blockTime,
      feeLamports: tx.meta?.fee ?? null,
      computeUnitsConsumed: tx.meta?.computeUnitsConsumed ?? null,
      instructionCount: tx.transaction.message.instructions.length,
      innerInstructionGroups: tx.meta?.innerInstructions?.length ?? 0,
      failedProgram: failedProgram ?? null,
      logs,
    },
  };
}

function rpcErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message.slice(0, 240) : String(error).slice(0, 240);
}
