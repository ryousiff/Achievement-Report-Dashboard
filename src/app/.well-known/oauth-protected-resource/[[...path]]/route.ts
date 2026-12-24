import { NextResponse } from "next/server";
import { appUrl, CONNECTOR_SCOPE, connectorUrl } from "@/lib/claude-oauth";

export const dynamic = "force-dynamic";

/** Served at the root and at /api/mcp under it, the two places Claude looks. */
export function GET() {
  return NextResponse.json({ resource: connectorUrl(), authorization_servers: [appUrl()], scopes_supported: [CONNECTOR_SCOPE], bearer_methods_supported: ["header"] });
}
