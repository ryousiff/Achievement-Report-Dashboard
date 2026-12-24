import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { agreementPeriods, WHOLE_AGREEMENT } from "@/lib/client-agreements";
import { db } from "@/lib/db";

/** Saving an unchanged count is meaningful: it confirms the item is still open and refreshes its date.
 * Sets the delivered count of one MANUAL item, for one agreement month or for the whole agreement. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ agreementId: string }> }) {
  const user = await requireFeature(request, "manage_clients");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const body = (await request.json().catch(() => null)) as { itemId?: unknown; periodIndex?: unknown; done?: unknown } | null;
  const periodIndex = Number(body?.periodIndex);
  const done = Number(body?.done);
  if (typeof body?.itemId !== "string" || !Number.isInteger(periodIndex) || !Number.isInteger(done) || done < 0 || done > 1000) return NextResponse.json({ error: "قيمة غير صحيحة." }, { status: 400 });
  const item = await db.clientAgreementItem.findFirst({ where: { id: body.itemId, agreementId, source: "MANUAL" }, select: { id: true, recurrence: true, agreement: { select: { startDate: true, endDate: true } } } });
  if (!item) return NextResponse.json({ error: "البند غير موجود." }, { status: 404 });
  const valid = item.recurrence === "MONTHLY"
    ? periodIndex >= 0 && periodIndex < agreementPeriods(item.agreement.startDate, item.agreement.endDate).length
    : periodIndex === WHOLE_AGREEMENT;
  if (!valid) return NextResponse.json({ error: "قيمة غير صحيحة." }, { status: 400 });
  await db.clientAgreementProgress.upsert({ where: { itemId_periodIndex: { itemId: item.id, periodIndex } }, create: { itemId: item.id, periodIndex, done, updatedById: user.id }, update: { done, updatedById: user.id } });
  return NextResponse.json({ ok: true });
}
