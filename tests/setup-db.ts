// Rebuilds the throwaway test database: drop schema, apply migrations, seed. Refuses any URL that isn't the test DB.
import { execSync } from "node:child_process";
import { loadTestEnv } from "./env";

export default async function setup() {
  const env = loadTestEnv();
  if (!/cabin_test/.test(env.DATABASE_URL)) throw new Error("Refusing to reset a non-test database");
  const run = (cmd: string) => execSync(cmd, { stdio: "pipe", env: { ...process.env, ...env } });
  run(`npx prisma db execute --url "${env.DATABASE_URL}" --stdin <<'SQL'
DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;
SQL`);
  run("npx prisma migrate deploy");
  run("npx tsx prisma/seed.ts");
}
