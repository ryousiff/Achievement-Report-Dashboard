import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { parseAgreementInput } from "@/lib/client-agreements";
import { listAgreements } from "@/lib/client-agreements-data";
import { db } from "@/lib/db";

export async function GET(request: NextRequest) {
  if (!(await requireFeature(request, "view_dashboard"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ agreements: await listAgreements() });
}

export async function POST(request: NextRequest) {
  if (!(await requireFeature(request, "manage_clients"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const result = parseAgreementInput(await request.json().catch(() => null));
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const { items, ...agreement } = result.data;
  if (!(await db.client.findUnique({ where: { id: agreement.clientId }, select: { id: true } }))) return NextResponse.json({ error: "العميل غير موجود." }, { status: 404 });
  const created = await db.clientAgreement.create({
    data: { ...agreement, items: { create: items.map(({ title, quantity, recurrence, source }, sortOrder) => ({ title, quantity, recurrence, source, sortOrder })) } },
    select: { id: true },
  });
  return NextResponse.json({ agreement: created }, { status: 201 });
}
