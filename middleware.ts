import { NextResponse, type NextRequest } from "next/server";
import { cookieOptions, SESSION_COOKIE, signSession, verifySession } from "./lib/session";

const PUBLIC = ["/login", "/api/auth/login"];

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const user = await verifySession(req.cookies.get(SESSION_COOKIE)?.value);

  if (PUBLIC.includes(pathname)) {
    if (user && pathname === "/login") return NextResponse.redirect(new URL("/", req.url));
    return NextResponse.next();
  }
  if (!user) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const url = new URL("/login", req.url);
    return NextResponse.redirect(url);
  }
  // Sliding expiry: re-issue on every authenticated request.
  const res = NextResponse.next();
  res.cookies.set(SESSION_COOKIE, await signSession(user), cookieOptions);
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|robots.txt).*)"],
};
