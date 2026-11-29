import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIES = ["authjs.session-token", "__Secure-authjs.session-token"];

/** Fast gate: no session cookie → sign-in page. Pages still verify the session via requireUser(). */
export function proxy(req: NextRequest) {
  const hasSession = SESSION_COOKIES.some((c) => req.cookies.has(c));
  if (hasSession) return NextResponse.next();
  const url = new URL("/signin", req.url);
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!signin|api/auth|api/cron|_next/static|_next/image|favicon.ico).*)"],
};
