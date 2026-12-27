import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { parseItemNotes } from "@/lib/client-agreements";
import { db } from "@/lib/db";

/** Sets or clears one item's note. Open to the whole team, like recording progress. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ agreementId: string }> }) {
  if (!(await requireFeature(request, "view_dashboard"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const body = (await request.json().catch(() => null)) as { itemId?: unknown; notes?: unknown } | null;
  if (typeof body?.itemId !== "string" || typeof body.notes !== "string") return NextResponse.json({ error: "قيمة غير صحيحة." }, { status: 400 });
  const result = parseItemNotes(body.notes);
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 });
  const { count } = await db.clientAgreementItem.updateMany({ where: { id: body.itemId, agreementId }, data: { notes: result.notes } });
  return count ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "البند غير موجود." }, { status: 404 });
}
