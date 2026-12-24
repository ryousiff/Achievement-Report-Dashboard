import { NextRequest, NextResponse } from "next/server";
import { CLAUDE_CALLBACK, CLAUDE_CLIENT_ID, CONNECTOR_SCOPE } from "@/lib/claude-oauth";

/** Claude registers itself on every new connection. Only its own callback is accepted, so every
 * registration is the same public client and nothing has to be stored. */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { redirect_uris?: unknown } | null;
  if (!Array.isArray(body?.redirect_uris) || !body.redirect_uris.includes(CLAUDE_CALLBACK)) return NextResponse.json({ error: "invalid_redirect_uri" }, { status: 400 });
  return NextResponse.json({
    client_id: CLAUDE_CLIENT_ID,
    client_name: "Claude",
    redirect_uris: [CLAUDE_CALLBACK],
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    token_endpoint_auth_method: "none",
    scope: CONNECTOR_SCOPE,
  }, { status: 201 });
}
