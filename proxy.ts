import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { verifySession, COOKIE_NAME } from "@/lib/session";

/**
 * Route proxy (Next.js 16 "middleware" successor).
 * Protected route patterns:
 *  - /app  and everything beneath it  → redirect to /login
 *  - /api/documents and sub-paths     → return 401 JSON
 */
export async function proxy(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const cookieValue = req.cookies.get(COOKIE_NAME)?.value;
  if (cookieValue) {
    const userId = await verifySession(cookieValue);
    if (userId) return NextResponse.next();
  }

  // API routes get a 401 instead of a redirect
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const loginUrl = new URL("/login", req.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/app/:path*", "/api/documents/:path*"],
};
