import type { NextRequest } from "next/server";
import { requireFeature } from "@/lib/access";
import { db } from "@/lib/db";
import { parseOrientation, pdfMessage, pdfResponse, pdfSignIn } from "@/lib/pdf";

/** The report as a PDF file, exactly as it is saved now. It changes nothing in the report. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ reportId: string }> }) {
  const user = await requireFeature(request, "export_report");
  if (!user) return pdfSignIn();
  const { reportId } = await params;
  const report = await db.report.findFirst({ where: { id: reportId, client: { active: true } }, select: { id: true } });
  if (!report) return pdfMessage(404, "التقرير غير موجود.");
  return pdfResponse(user.id, `/print/report/${report.id}?orientation=${parseOrientation(request.nextUrl.searchParams.get("orientation"))}`);
}
