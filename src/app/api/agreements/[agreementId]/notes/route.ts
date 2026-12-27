import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { saveItemNotes } from "@/lib/client-agreements-data";

/** Sets or clears one item's note. Open to the whole team, like recording progress. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ agreementId: string }> }) {
  if (!(await requireFeature(request, "view_dashboard"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const body = (await request.json().catch(() => null)) as { itemId?: unknown; notes?: unknown } | null;
  if (typeof body?.itemId !== "string" || typeof body.notes !== "string") return NextResponse.json({ error: "قيمة غير صحيحة." }, { status: 400 });
  const result = await saveItemNotes({ itemId: body.itemId, agreementId, notes: body.notes });
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: result.status });
}
