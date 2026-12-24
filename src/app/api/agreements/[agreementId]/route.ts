import { NextRequest, NextResponse } from "next/server";
import { canManageAgreements, requireFeature } from "@/lib/access";
import { parseAgreementInput } from "@/lib/client-agreements";
import { updateAgreement } from "@/lib/client-agreements-data";
import { db } from "@/lib/db";

type Context = { params: Promise<{ agreementId: string }> };

export async function PUT(request: NextRequest, { params }: Context) {
  const user = await requireFeature(request, "view_dashboard");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageAgreements(user)) return NextResponse.json({ error: "تعديل الاتفاقات للـHR فقط." }, { status: 403 });
  const input = parseAgreementInput(await request.json().catch(() => null));
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
  const result = await updateAgreement((await params).agreementId, input.data);
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: result.status });
}

export async function DELETE(request: NextRequest, { params }: Context) {
  const user = await requireFeature(request, "view_dashboard");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageAgreements(user)) return NextResponse.json({ error: "حذف الاتفاقات للـHR فقط." }, { status: 403 });
  const { agreementId } = await params;
  const { count } = await db.clientAgreement.deleteMany({ where: { id: agreementId } });
  return count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "الاتفاق غير موجود." }, { status: 404 });
}
