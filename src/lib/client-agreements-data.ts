import { db } from "@/lib/db";
import { agreementProgress } from "@/lib/client-agreements";

const DAY_MS = 86_400_000;

/** Active clients' agreements with their progress. Read-only and database-only: never calls Meta. */
export async function listAgreements(now = new Date()) {
  const agreements = await db.clientAgreement.findMany({
    where: { client: { active: true } },
    orderBy: [{ endDate: "asc" }, { createdAt: "asc" }],
    include: {
      client: { select: { id: true, name: true, logoUrl: true, connections: { where: { platform: "INSTAGRAM", sourceAccountId: { not: null } }, select: { lastSuccessfulSyncAt: true } } } },
      items: { orderBy: { sortOrder: "asc" }, include: { progress: { select: { periodIndex: true, done: true, updatedAt: true, updatedBy: { select: { name: true, email: true } } } } } },
    },
  });
  return Promise.all(agreements.map(async (agreement) => {
    const { client, items, ...fields } = agreement;
    const range = { gte: agreement.startDate, lt: new Date(agreement.endDate.valueOf() + DAY_MS) };
    const [posts, reports] = await Promise.all([
      items.some((item) => item.source.startsWith("INSTAGRAM"))
        ? db.socialPost.findMany({ where: { mediaSource: "OWNED", publishedAt: range, connection: { clientId: client.id, platform: "INSTAGRAM" } }, select: { mediaType: true, publishedAt: true } })
        : [],
      items.some((item) => item.source === "REPORT")
        ? db.report.findMany({ where: { clientId: client.id, status: { in: ["APPROVED", "EXPORTED"] }, periodStart: range }, select: { periodStart: true } })
        : [],
    ]);
    const syncs = client.connections.map((connection) => connection.lastSuccessfulSyncAt).filter((date) => date !== null);
    return {
      id: fields.id,
      title: fields.title,
      invoiceNumber: fields.invoiceNumber,
      notes: fields.notes,
      startDate: fields.startDate.toISOString().slice(0, 10),
      endDate: fields.endDate.toISOString().slice(0, 10),
      client: { id: client.id, name: client.name, logoUrl: client.logoUrl },
      // Without a connected, synced account a zero means "unknown", so the page has to say so.
      instagramConnected: client.connections.length > 0,
      instagramSyncedAt: syncs.length ? new Date(Math.max(...syncs.map((date) => date.valueOf()))).toISOString() : null,
      ...agreementProgress({ ...fields, items: items.map((item) => ({ ...item, progress: item.progress.map(({ updatedBy, ...entry }) => ({ ...entry, updatedBy: updatedBy?.name ?? updatedBy?.email ?? null })) })) }, { posts, reports: reports.map((report) => report.periodStart) }, now),
    };
  }));
}
