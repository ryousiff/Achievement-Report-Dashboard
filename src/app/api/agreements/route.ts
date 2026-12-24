import { NextRequest, NextResponse } from "next/server";
import { canManageAgreements, requireFeature } from "@/lib/access";
import { parseAgreementInput } from "@/lib/client-agreements";
import { createAgreement, listAgreements } from "@/lib/client-agreements-data";

export async function GET(request: NextRequest) {
  if (!(await requireFeature(request, "view_dashboard"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  return NextResponse.json({ agreements: await listAgreements() });
}

export async function POST(request: NextRequest) {
  const user = await requireFeature(request, "view_dashboard");
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canManageAgreements(user)) return NextResponse.json({ error: "إضافة الاتفاقات للـHR فقط." }, { status: 403 });
  const input = parseAgreementInput(await request.json().catch(() => null));
  if (!input.ok) return NextResponse.json({ error: input.error }, { status: 400 });
  const result = await createAgreement(input.data);
  return result.ok ? NextResponse.json({ agreement: { id: result.id } }, { status: 201 }) : NextResponse.json({ error: result.error }, { status: result.status });
}
