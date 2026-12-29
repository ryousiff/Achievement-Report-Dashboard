"use client";

import { type ComponentProps, useEffect, useState } from "react";
import { AdsReportPreview, copy, ReportPreview, savedReportBlocks } from "../dashboard";

/** The dashboard's own previews, opened by the server to make a PDF (src/lib/pdf.ts). The slides measure
 * their text to decide where a page ends, so they wait for the fonts. */
function useFontsReady() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const fonts = ["Zarid", "Manrope", "IBM Plex Sans Arabic"].flatMap((family) => [400, 500, 600, 700].map((weight) => document.fonts.load(`${weight} 20px "${family}"`, "أ1a").catch(() => [])));
    void Promise.all(fonts).then(() => setReady(true));
  }, []);
  return ready;
}

const stay = () => undefined;

export function PrintReport({ blocks, ...report }: Omit<ComponentProps<typeof ReportPreview>, "t" | "blocks" | "onClose"> & { blocks: Parameters<typeof savedReportBlocks>[0] }) {
  const [saved] = useState(() => savedReportBlocks(blocks, copy.AR));
  return useFontsReady() ? <ReportPreview {...report} t={copy.AR} blocks={saved} onClose={stay} /> : null;
}

export function PrintAds(props: Omit<ComponentProps<typeof AdsReportPreview>, "t" | "onClose">) {
  return useFontsReady() ? <AdsReportPreview {...props} t={copy.AR} onClose={stay} /> : null;
}
