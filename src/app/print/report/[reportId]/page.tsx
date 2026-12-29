import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { parseOrientation } from "@/lib/pdf";
import { getSessionUser } from "@/lib/session";
import { PrintReport } from "../../print-preview";

type Props = { params: Promise<{ reportId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> };

async function loadReport({ params }: Props) {
  if (!(await getSessionUser({ cookies: await cookies() }))) notFound();
  const report = await db.report.findFirst({ where: { id: (await params).reportId, client: { active: true } }, include: { client: { select: { name: true, logoUrl: true } }, blocks: { orderBy: { position: "asc" }, select: { type: true, position: true, content: true } } } });
  return report ?? notFound();
}

/** Becomes the file's name. */
export async function generateMetadata(props: Props): Promise<Metadata> {
  const report = await loadReport(props);
  return { title: report.title.includes(report.client.name) ? report.title : `${report.title} - ${report.client.name}` };
}

export default async function PrintReportPage(props: Props) {
  const report = await loadReport(props);
  return (
    <PrintReport
      reportId={report.id}
      reportTitle={report.title}
      clientId={report.clientId}
      periodStart={report.periodStart.toISOString().slice(0, 10)}
      periodEnd={report.periodEnd.toISOString().slice(0, 10)}
      clientLogo={report.client.logoUrl}
      clientName={report.client.name}
      blocks={report.blocks}
      initialOrientation={parseOrientation((await props.searchParams).orientation)}
    />
  );
}
