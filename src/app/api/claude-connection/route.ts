import { NextRequest, NextResponse } from "next/server";
import { CONNECTOR_SCOPE, connectorUrl } from "@/lib/claude-oauth";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

/** The link an employee adds in Claude, built from the dashboard's configured address so it follows a
 * change of server or domain, and whether their own Claude is connected. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const connections = await db.claudeConnection.findMany({ where: { userId: user.id, refreshExpiresAt: { gt: new Date() } }, select: { scope: true } });
  // Approved before Claude could do more than متابعة العملاء: works as before until they connect again.
  const outdated = connections.some((connection) => connection.scope !== CONNECTOR_SCOPE);
  return NextResponse.json({ url: connectorUrl(), connected: connections.length > 0, outdated });
}
