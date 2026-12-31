import { NextRequest, NextResponse } from "next/server";
import { authTokenFor } from "./lib/auth-token";

/**
 * Without COACH_APP_PASSCODE the app opens straight to the table, which is right
 * for one person on their own computer. Set it before exposing the app anywhere.
 */
export async function middleware(req: NextRequest) {
  const passcode = process.env.COACH_APP_PASSCODE;
  if (!passcode || req.cookies.get("coach_auth")?.value === (await authTokenFor(passcode))) {
    return NextResponse.next();
  }
  if (req.nextUrl.pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "Log in first." }, { status: 401 });
  }
  return NextResponse.redirect(new URL("/login", req.url));
}

export const config = {
  matcher: ["/app/:path*", "/api/((?!auth/).*)"],
};
