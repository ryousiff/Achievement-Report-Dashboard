import { NextRequest, NextResponse } from "next/server";
import { connectionQuery, parseConnectionRequest, pendingConnectionCookie } from "@/lib/claude-oauth";
import { createSignInAuthorizationUrl } from "@/lib/google";

/** Google sign-in from the connection page. The request waits in a short-lived cookie, and the Google
 * callback only ever returns to /oauth/authorize, which checks it again: no redirect target is accepted. */
export async function GET(request: NextRequest) {
  const connection = parseConnectionRequest(request.nextUrl.searchParams);
  if (!connection) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  try {
    const response = NextResponse.redirect(createSignInAuthorizationUrl());
    response.cookies.set(pendingConnectionCookie, connectionQuery(connection), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", maxAge: 600, path: "/api/auth/google/callback" });
    return response;
  } catch {
    return NextResponse.json({ error: "Google sign-in is not configured." }, { status: 503 });
  }
}
