import { NextResponse } from "next/server";
import { checkCredentials, clearFailures, clientIp, lockedFor, recordFailure } from "@/lib/auth";
import { parseBody } from "@/lib/http";
import { cookieOptions, SESSION_COOKIE, signSession } from "@/lib/session";
import { loginSchema } from "@/lib/validation";

export async function POST(req: Request) {
  const ip = clientIp(req.headers);
  const wait = lockedFor(ip);
  if (wait > 0) {
    return NextResponse.json({ error: `Too many attempts. Try again in ${Math.ceil(wait / 60)} min.` }, { status: 429 });
  }
  const body = await parseBody(req, loginSchema);
  if (!body.ok) return body.res;
  const { username, password } = body.data;
  if (!(await checkCredentials(username, password))) {
    recordFailure(ip);
    return NextResponse.json({ error: "Username or password is incorrect." }, { status: 401 });
  }
  clearFailures(ip);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, await signSession(username), cookieOptions);
  return res;
}
