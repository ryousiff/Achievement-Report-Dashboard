import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { isValidBudgetMonth, isValidBudgetYear } from "@/lib/ad-budget";
import { buildAdsReport } from "@/lib/ads-report";
import { db } from "@/lib/db";
import { parseOrientation } from "@/lib/pdf";
import { getSessionUser } from "@/lib/session";
import type { AdsReportResponse } from "../../../dashboard";
import { PrintAds } from "../../print-preview";

type Props = { params: Promise<{ clientId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function loadClient({ params, searchParams }: Props) {
  if (!(await getSessionUser({ cookies: await cookies() }))) notFound();
  const query = await searchParams;
  const year = Number(query.year);
  const month = Number(query.month);
  const client = isValidBudgetYear(year) && isValidBudgetMonth(month) && await db.client.findFirst({ where: { id: (await params).clientId, active: true }, select: { id: true, name: true, logoUrl: true } });
  return client ? { client, year, month, orientation: parseOrientation(query.orientation) } : notFound();
}

/** Becomes the file's name. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const { client, year, month } = await loadClient(props);
  return { title: `تقرير الإعلانات ${year}-${String(month).padStart(2, "0")} - ${client.name}` };
}

export default async function PrintAdsPage(props: Props) {
  const { client, year, month, orientation } = await loadClient(props);
  const report = JSON.parse(JSON.stringify(await buildAdsReport(client.id, year, month))) as AdsReportResponse;
  return <PrintAds clientName={client.name} clientLogo={client.logoUrl} year={year} month={month} report={report} initialOrientation={orientation} />;
}
