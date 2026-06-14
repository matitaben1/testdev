import { execSync } from "node:child_process";

export function run(cmd: string, cwd?: string): string {
  return execSync(cmd, { cwd, stdio: ["ignore", "pipe", "ignore"] }).toString();
}

