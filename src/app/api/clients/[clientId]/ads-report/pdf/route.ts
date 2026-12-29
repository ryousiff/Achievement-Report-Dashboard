import type { NextRequest } from "next/server";
import { requireFeature } from "@/lib/access";
import { isValidBudgetMonth, isValidBudgetYear } from "@/lib/ad-budget";
import { db } from "@/lib/db";
import { parseOrientation, pdfMessage, pdfResponse, pdfSignIn } from "@/lib/pdf";

/** One month of a client's ads as a PDF file. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ clientId: string }> }) {
  const user = await requireFeature(request, "manage_sponsored_ads");
  if (!user) return pdfSignIn();
  const { clientId } = await params;
  const query = request.nextUrl.searchParams;
  const year = Number(query.get("year"));
  const month = Number(query.get("month"));
  if (!isValidBudgetYear(year) || !isValidBudgetMonth(month)) return pdfMessage(400, "الشهر غير صحيح.");
  const client = await db.client.findFirst({ where: { id: clientId, active: true }, select: { id: true } });
  if (!client) return pdfMessage(404, "العميل غير موجود.");
  return pdfResponse(user.id, `/print/ads/${client.id}?year=${year}&month=${month}&orientation=${parseOrientation(query.get("orientation"))}`);
}
