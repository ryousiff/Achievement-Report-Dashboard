import { db } from "@/lib/db";
import { agreementPeriods, agreementProgress, parseItemNotes, WHOLE_AGREEMENT, type AgreementInput } from "@/lib/client-agreements";

const DAY_MS = 86_400_000;

/** Active clients' agreements with their progress. Read-only and database-only: never calls Meta. */
export async function listAgreements(now = new Date(), clientId?: string) {
  const agreements = await db.clientAgreement.findMany({
    where: { clientId, client: { active: true } },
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

type SaveResult = { ok: true; id: string } | { ok: false; status: 400 | 404 | 409; error: string };
const failed = (status: 400 | 404 | 409, error: string): SaveResult => ({ ok: false, status, error });

export async function createAgreement({ items, ...agreement }: AgreementInput): Promise<SaveResult> {
  if (!(await db.client.findUnique({ where: { id: agreement.clientId }, select: { id: true } }))) return failed(404, "العميل غير موجود.");
  const created = await db.clientAgreement.create({
    data: { ...agreement, items: { create: items.map(({ title, quantity, recurrence, source, notes }, sortOrder) => ({ title, quantity, recurrence, source, notes, sortOrder })) } },
    select: { id: true },
  });
  return { ok: true, id: created.id };
}

/** Replaces the agreement's details and items. The client is fixed once an agreement exists; items sent
 * with an id of this agreement keep their counts, and items left out are deleted with theirs. */
export async function updateAgreement(agreementId: string, input: AgreementInput): Promise<SaveResult> {
  const existing = await db.clientAgreement.findUnique({ where: { id: agreementId }, select: { items: { select: { id: true } } } });
  if (!existing) return failed(404, "الاتفاق غير موجود.");
  const { items, title, invoiceNumber, startDate, endDate, notes } = input;
  const ownIds = new Set(existing.items.map((item) => item.id));
  const keptIds = items.flatMap((item) => (item.id && ownIds.has(item.id) ? [item.id] : []));
  await db.$transaction([
    db.clientAgreementItem.deleteMany({ where: { agreementId, id: { notIn: keptIds } } }),
    db.clientAgreement.update({ where: { id: agreementId }, data: { title, invoiceNumber, startDate, endDate, notes } }),
    ...items.map(({ id, ...item }, sortOrder) => id && ownIds.has(id)
      ? db.clientAgreementItem.update({ where: { id }, data: { ...item, sortOrder } })
      : db.clientAgreementItem.create({ data: { ...item, sortOrder, agreementId } })),
  ]);
  return { ok: true, id: agreementId };
}

/** Sets the delivered count of one MANUAL item, for one agreement month or for the whole agreement.
 * Saving an unchanged count is meaningful: it confirms the item is still open and refreshes its date.
 * With `expected`, nothing is saved if someone changed the count since the caller read it. */
export async function saveItemProgress({ itemId, agreementId, periodIndex, done, expected, userId }: { itemId: string; agreementId?: string; periodIndex: number; done: number; expected?: number; userId: string }): Promise<SaveResult> {
  if (!Number.isInteger(periodIndex) || !Number.isInteger(done) || done < 0 || done > 1000) return failed(400, "قيمة غير صحيحة.");
  const item = await db.clientAgreementItem.findFirst({ where: { id: itemId, agreementId }, select: { id: true, source: true, recurrence: true, agreement: { select: { startDate: true, endDate: true } }, progress: { where: { periodIndex }, select: { done: true } } } });
  if (!item) return failed(404, "البند غير موجود.");
  if (item.source !== "MANUAL") return failed(400, "هذا البند ينحسب تلقائياً، فما يتسجل يدوياً.");
  const valid = item.recurrence === "MONTHLY"
    ? periodIndex >= 0 && periodIndex < agreementPeriods(item.agreement.startDate, item.agreement.endDate).length
    : periodIndex === WHOLE_AGREEMENT;
  if (!valid) return failed(400, "قيمة غير صحيحة.");
  const current = item.progress[0]?.done ?? 0;
  if (expected !== undefined && expected !== current) return failed(409, `العدد المسجل الحين ${current}، مو ${expected}. ما تغير شي.`);
  await db.clientAgreementProgress.upsert({ where: { itemId_periodIndex: { itemId, periodIndex } }, create: { itemId, periodIndex, done, updatedById: userId }, update: { done, updatedById: userId } });
  return { ok: true, id: itemId };
}

/** Sets or clears one item's note. With `expected`, nothing is saved if someone changed it since the
 * caller read it, so one employee's note never silently replaces another's. */
export async function saveItemNotes({ itemId, agreementId, notes, expected }: { itemId: string; agreementId?: string; notes: string; expected?: string }): Promise<SaveResult> {
  const input = parseItemNotes(notes);
  if (!input.ok) return failed(400, input.error);
  const item = await db.clientAgreementItem.findFirst({ where: { id: itemId, agreementId }, select: { notes: true } });
  if (!item) return failed(404, "البند غير موجود.");
  if (expected !== undefined && expected.trim() !== (item.notes ?? "")) return failed(409, `الملاحظة الحالية مختلفة: "${item.notes ?? ""}". لم يتغير شيء.`);
  await db.clientAgreementItem.update({ where: { id: itemId }, data: { notes: input.notes } });
  return { ok: true, id: itemId };
}
