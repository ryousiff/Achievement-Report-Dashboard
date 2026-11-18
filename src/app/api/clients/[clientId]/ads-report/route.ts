import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/access";
import { isValidBudgetMonth, isValidBudgetYear } from "@/lib/ad-budget";
import { buildAdsReport } from "@/lib/ads-report";
import { logEvent } from "@/lib/observability";

/** Per-ad journey report for one budget month: campaigns → ads → objective-matched results,
 * spend, and cost per result. `year`/`month` are required — the page and PDF are month-scoped. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ clientId: string }> }) {
  if (!(await requireFeature(request, "manage_sponsored_ads"))) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const { clientId } = await params;
  const year = Number(request.nextUrl.searchParams.get("year"));
  const month = Number(request.nextUrl.searchParams.get("month"));
  if (!isValidBudgetYear(year) || !isValidBudgetMonth(month)) {
    return NextResponse.json({ error: "A valid year and month are required." }, { status: 400 });
  }
  try {
    return NextResponse.json(await buildAdsReport(clientId, year, month));
  } catch (error) {
    logEvent("ads.report.failed", { clientId, code: error instanceof Error ? error.message : "ADS_REPORT_FAILED" });
    return NextResponse.json({ error: "Could not build the ads report." }, { status: 500 });
  }
}
