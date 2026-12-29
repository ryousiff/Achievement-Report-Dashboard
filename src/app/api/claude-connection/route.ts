import { NextRequest, NextResponse } from "next/server";
import { connectorUrl } from "@/lib/claude-oauth";
import { db } from "@/lib/db";
import { getSessionUser } from "@/lib/session";

/** The link an employee adds in Claude, built from the dashboard's configured address so it follows a
 * change of server or domain, and whether their own Claude is connected. */
export async function GET(request: NextRequest) {
  const user = await getSessionUser(request);
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const connections = await db.claudeConnection.count({ where: { userId: user.id, refreshExpiresAt: { gt: new Date() } } });
  return NextResponse.json({ url: connectorUrl(), connected: connections > 0 });
}
