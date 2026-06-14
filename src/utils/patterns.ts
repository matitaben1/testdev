// Common secret-leak patterns. Extend as needed.
export const SECRET_PATTERNS: { rule: string; re: RegExp }[] = [
  { rule: "secret/aws-key", re: /AKIA[0-9A-Z]{16}/ },
  { rule: "secret/private-key", re: /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/ },
  { rule: "secret/generic-api", re: /(api|secret|token)[_-]?key["'\s:=]+[A-Za-z0-9-_]{20,}/i },
  { rule: "secret/solana-seed", re: /\b([a-z]+\s){11,23}[a-z]+\b/ }, // BIP39-ish, needs further validation
  { rule: "secret/base58-key", re: /\b[1-9A-HJ-NP-Za-km-z]{86,88}\b/ }, // possible base58 private key
];

export function scanForSecrets(text: string) {
  return SECRET_PATTERNS.filter((p) => p.re.test(text)).map((p) => p.rule);
}

