import { NextResponse } from "next/server";
import { appUrl, CONNECTOR_SCOPE } from "@/lib/claude-oauth";

export const dynamic = "force-dynamic";

export function GET() {
  return NextResponse.json({
    issuer: appUrl(),
    authorization_endpoint: appUrl("/oauth/authorize"),
    token_endpoint: appUrl("/api/oauth/token"),
    registration_endpoint: appUrl("/api/oauth/register"),
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    scopes_supported: [CONNECTOR_SCOPE],
  });
}
