import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { saveItemProgress } from "@/lib/client-agreements-data";

/** Open to the whole team, unlike the agreement itself: whoever finishes the work marks it. */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ agreementId: string }> }) {
  const user = await requireFeature(request, "view_dashboard");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { agreementId } = await params;
  const body = (await request.json().catch(() => null)) as { itemId?: unknown; periodIndex?: unknown; done?: unknown } | null;
  if (typeof body?.itemId !== "string") return NextResponse.json({ error: "قيمة غير صحيحة." }, { status: 400 });
  const result = await saveItemProgress({ itemId: body.itemId, agreementId, periodIndex: Number(body.periodIndex), done: Number(body.done), userId: user.id });
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: result.error }, { status: result.status });
}
