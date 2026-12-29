import { existsSync } from "node:fs";
import { NextResponse } from "next/server";
import type { Browser } from "puppeteer-core";
import { logError } from "@/lib/observability";
import { createSession, endSession, sessionCookieName } from "@/lib/session";

/** PDFs made on the server: headless Chromium opens the /print pages, which show the same slides as the
 * dashboard's preview, and prints them. Nothing is stored; a link makes the file when it is opened. */

const RENDER_MS = 60_000;
const IMAGES_MS = 15_000;

export type Orientation = "landscape" | "portrait";
export const parseOrientation = (value: unknown): Orientation => (value === "portrait" ? "portrait" : "landscape");

const chromiumPath = () => [process.env.CHROMIUM_PATH, "/usr/bin/chromium-browser", "/usr/bin/chromium", "/usr/bin/google-chrome"].find((path) => path && existsSync(path));
export const pdfAvailable = () => Boolean(chromiumPath());

// One at a time: each Chromium takes a few hundred MB, and the web server shares that memory.
let last: Promise<unknown> = Promise.resolve();
function inTurn<T>(work: () => Promise<T>) {
  const turn = last.then(work, work);
  last = turn.catch(() => undefined);
  return turn;
}

/** Prints one /print page as the given user, whose permissions decide what it may show. */
export const renderPdf = (userId: string, path: string) => inTurn(async () => {
  const executablePath = chromiumPath();
  if (!executablePath) throw new Error("CHROMIUM_MISSING");
  const { launch } = await import("puppeteer-core");
  // Never NEXTAUTH_URL: the page is read from this same server, whatever its public address is.
  const origin = `http://127.0.0.1:${process.env.PORT || 3000}`;
  const session = await createSession(userId, 2 * RENDER_MS);
  let browser: Browser | undefined;
  try {
    // Chromium's own sandbox needs privileges a container does not have. It only opens our own page.
    browser = await launch({ executablePath, args: ["--no-sandbox", "--disable-dev-shm-usage"], timeout: RENDER_MS, protocolTimeout: RENDER_MS });
    const page = await browser.newPage();
    page.setDefaultTimeout(RENDER_MS);
    await page.setViewport({ width: 1440, height: 1400 });
    await browser.setCookie({ name: sessionCookieName, value: session.token, domain: "127.0.0.1", path: "/", httpOnly: true });
    const response = await page.goto(origin + path, { waitUntil: "domcontentloaded" });
    if (!response?.ok()) throw new Error(`PRINT_PAGE_${response?.status() ?? "FAILED"}`);
    await page.waitForSelector(".slide-closing");
    // A picture that never arrives is left out rather than losing the whole file.
    await page.evaluate((limit) => Promise.race([
      Promise.all([...document.images].map((image) => image.complete || new Promise((done) => { image.onload = image.onerror = done; }))),
      new Promise((done) => setTimeout(done, limit)),
    ]).then(() => undefined), IMAGES_MS);
    const title = await page.title();
    return { title, file: await page.pdf({ preferCSSPageSize: true, printBackground: true, timeout: RENDER_MS }) };
  } finally {
    await browser?.close().catch(() => undefined);
    await endSession(session.token);
  }
});

/** These links are opened by people, so problems are a readable page and not JSON. */
export function pdfMessage(status: number, message: string) {
  return new NextResponse(
    `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>PDF | Kaan</title><body style="font:18px/1.8 system-ui,sans-serif;max-width:32rem;margin:20vh auto;padding:0 1rem;color:#1a1a1a"><p>${message}</p><p><a href="/" style="color:#3c0b5e">فتح الداشبورد</a></p>`,
    { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}
export const pdfSignIn = () => pdfMessage(401, "سجّل الدخول إلى الداشبورد أولًا، ثم افتح رابط الملف مرة أخرى.");

export async function pdfResponse(userId: string, path: string) {
  try {
    const { title, file } = await renderPdf(userId, path);
    return new NextResponse(new Uint8Array(file), {
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="report.pdf"; filename*=UTF-8''${encodeURIComponent(`${title}.pdf`)}`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    logError("pdf.render_failed", error, { path });
    return pdfMessage(500, "تعذر إنشاء ملف PDF. أعد المحاولة، أو صدّره من الداشبورد من زر «معاينة وتصدير».");
  }
}
