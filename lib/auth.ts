import bcrypt from "bcryptjs";
import { timingSafeEqual } from "node:crypto";

const MAX_FAILURES = 5;
const LOCK_MS = 5 * 60 * 1000;
const failures = new Map<string, { count: number; until: number }>();

/** Seconds left on a lockout for this IP, or 0. */
export function lockedFor(ip: string, nowMs = Date.now()): number {
  const f = failures.get(ip);
  if (!f || f.until <= nowMs) return 0;
  return Math.ceil((f.until - nowMs) / 1000);
}

export function recordFailure(ip: string, nowMs = Date.now()) {
  const f = failures.get(ip);
  const count = f && f.until <= nowMs && f.until !== 0 ? 1 : (f?.count ?? 0) + 1;
  failures.set(ip, { count, until: count >= MAX_FAILURES ? nowMs + LOCK_MS : 0 });
}

export function clearFailures(ip: string) {
  failures.delete(ip);
}

export async function checkCredentials(username: string, password: string): Promise<boolean> {
  const wantUser = process.env.ADMIN_USERNAME ?? "";
  const hash = process.env.ADMIN_PASSWORD_HASH ?? "";
  const a = Buffer.from(username);
  const b = Buffer.from(wantUser);
  const userOk = a.length === b.length && timingSafeEqual(a, b);
  const passOk = hash ? await bcrypt.compare(password, hash) : false; // always run compare to keep timing flat
  return userOk && passOk && wantUser.length > 0;
}

export function clientIp(headers: Headers): string {
  return headers.get("x-forwarded-for")?.split(",")[0].trim() || headers.get("x-real-ip") || "local";
}
