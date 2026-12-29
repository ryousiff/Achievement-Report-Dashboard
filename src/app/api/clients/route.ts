import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { hasInternalApiAccess } from "@/lib/internal-api";
import { requireFeature } from "@/lib/access";
import { requiredText } from "@/lib/validators";

async function hasWorkspaceAccess(request: NextRequest) {
  return hasInternalApiAccess(request) || Boolean(await requireFeature(request, "view_dashboard"));
}

/** Adds each connection's latest job and last three runs. One small query per connection on purpose:
 * with a nested `take` across several connections, Prisma reads their whole sync history into memory. */
async function withLatestSyncs<C extends { id: string }, T extends { connections: C[] }>(clients: T[]) {
  const result = [];
  for (const client of clients) {
    const connections = [];
    for (const { id, ...connection } of client.connections) {
      const syncJobs = await db.syncJob.findMany({ where: { connectionId: id }, orderBy: { createdAt: "desc" }, take: 1, select: { status: true, type: true, attempts: true, runAfter: true, lastError: true } });
      const syncRuns = await db.syncRun.findMany({ where: { connectionId: id }, orderBy: { createdAt: "desc" }, take: 3, select: { status: true, startedAt: true, finishedAt: true, postsSynced: true, durationMs: true, errorMessage: true } });
      connections.push({ ...connection, syncJobs, syncRuns });
    }
    result.push({ ...client, connections });
  }
  return result;
}

export async function GET(request: NextRequest) {
  if (!(await hasWorkspaceAccess(request))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const archived = request.nextUrl.searchParams.get("archived") === "true";
  const clients = await db.client.findMany({ where: { active: !archived }, include: { connections: { where: { sourceAccountId: { not: null } }, select: { id: true, platform: true, displayName: true, lastSyncedAt: true, lastSuccessfulSyncAt: true, lastFailedSyncAt: true, lastFailureReason: true, tokenExpiresAt: true, sourceAccountId: true, historicalBackfillStatus: true, historicalBackfillProcessedPosts: true, historicalBackfillLastError: true } }, _count: { select: { reports: true } } }, orderBy: { name: "asc" } });
  return NextResponse.json({ clients: await withLatestSyncs(clients) });
}

export async function POST(request: NextRequest) {
  const user = await requireFeature(request, "manage_clients");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const { name } = await request.json();
    const client = await db.client.create({ data: { name: requiredText(name, "name") } });
    return NextResponse.json({ client }, { status: 201 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid request." }, { status: 400 });
  }
}
