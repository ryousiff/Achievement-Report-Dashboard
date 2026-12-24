import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { parseAgreementInput } from "@/lib/client-agreements";
import { db } from "@/lib/db";

type Context = { params: Promise<{ agreementId: string }> };

export async function PUT(request: NextRequest, { params }: Context) {
  if (!(await requireFeature(request, "manage_clients"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const result = parseAgreementInput(await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const existing = await db.clientAgreement.findUnique({ where: { id: agreementId }, select: { items: { select: { id: true } } } });
  if (!existing) return NextResponse.json({ error: "الاتفاق غير موجود." }, { status: 404 });
  // The client is fixed once an agreement exists; only ids that belong to this agreement are updated.
  const { items, title, invoiceNumber, startDate, endDate, notes } = result.data;
  const ownIds = new Set(existing.items.map((item) => item.id));
  const keptIds = items.flatMap((item) => (item.id && ownIds.has(item.id) ? [item.id] : []));
  await db.$transaction([
    db.clientAgreementItem.deleteMany({ where: { agreementId, id: { notIn: keptIds } } }),
    db.clientAgreement.update({ where: { id: agreementId }, data: { title, invoiceNumber, startDate, endDate, notes } }),
    ...items.map(({ id, ...item }, sortOrder) => id && ownIds.has(id)
      ? db.clientAgreementItem.update({ where: { id }, data: { ...item, sortOrder } })
      : db.clientAgreementItem.create({ data: { ...item, sortOrder, agreementId } })),
  ]);
  return NextResponse.json({ ok: true });
}

export async function DELETE(request: NextRequest, { params }: Context) {
  if (!(await requireFeature(request, "manage_clients"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const { count } = await db.clientAgreement.deleteMany({ where: { id: agreementId } });
  return count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "الاتفاق غير موجود." }, { status: 404 });
}
