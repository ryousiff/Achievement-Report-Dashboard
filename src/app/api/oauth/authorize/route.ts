import { NextRequest, NextResponse } from "next/server";
import { appUrl, callbackUrl, createConnectionCode, parseConnectionRequest } from "@/lib/claude-oauth";
import { getSessionUser } from "@/lib/session";

/** The employee's answer on /oauth/authorize. Must come from that page: another site must not be able
 * to approve a connection on their behalf. */
export async function POST(request: NextRequest) {
  if (request.headers.get("origin") !== appUrl()) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  const form = new URLSearchParams(await request.text());
  const connection = parseConnectionRequest(form);
  if (!connection) return NextResponse.json({ error: "invalid_request" }, { status: 400 });
  if (form.get("decision") !== "allow") return NextResponse.redirect(callbackUrl(connection, { error: "access_denied" }), 303);
  const user = await getSessionUser(request);
  // Signed out while the page was open: show it again, which asks for sign-in first.
  if (!user) return NextResponse.redirect(appUrl(`/oauth/authorize?${form}`), 303);
  return NextResponse.redirect(callbackUrl(connection, { code: await createConnectionCode(user.id, connection) }), 303);
}
