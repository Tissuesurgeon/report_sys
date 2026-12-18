import fs from "node:fs";
import path from "node:path";

export function loadTestEnv(): Record<string, string> {
  const txt = fs.readFileSync(path.join(__dirname, "..", ".env.test"), "utf8");
  const env: Record<string, string> = {};
  for (const line of txt.split("\n")) {
    const m = line.match(/^([A-Z_]+)="?(.*?)"?$/);
    if (m) env[m[1]] = m[2];
  }
  return env;
}
