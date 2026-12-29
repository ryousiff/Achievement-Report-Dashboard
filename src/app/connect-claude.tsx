"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Copy as CopyIcon, ExternalLink } from "lucide-react";

const CONNECTORS_PAGE = "https://claude.ai/customize/connectors";

const copy = {
  AR: {
    subtitle: "اربط حسابك في كلود مرة واحدة، ثم اكتب له ما أنجزته ليسجّله في متابعة العملاء باسمك.",
    link: "رابط الربط", linkHint: "انسخ هذا الرابط، ستحتاج إليه في الخطوة الثالثة.", copyLink: "نسخ الرابط", copied: "تم النسخ", open: "فتح صفحة الروابط في كلود",
    steps: "خطوات الربط", connected: "كلود مربوط بحسابك", notConnected: "كلود غير مربوط بحسابك بعد", disconnect: "فصل كلود",
    list: ["افتح صفحة الروابط في كلود بحسابك الذي تستخدمه في العمل.", "اضغط Add، ثم Add custom connector.", "الصق الرابط، ثم اضغط Continue. إذا ظهر خيار Sign-in method فاختر OAuth.", "اضغط Add، ثم Connect إذا ظهر لك.", "سجّل الدخول بحسابك في الداشبورد، ثم اضغط موافقة."],
    examples: "ماذا تكتب لكلود بعد الربط؟", exampleTeam: ["خلصنا تغطية فعالية العميل", "ماذا بقي للعميل هذا الشهر؟", "اكتب ملاحظة على الريلز: بانتظار مواد العميل"], exampleHr: "هذه فاتورة عميل، أضف بنودها إلى متابعة العملاء",
    automatic: "المنشورات والتقارير تُحسب تلقائيًا، ولا تحتاج إلى أن تكتبها لكلود.", error: "تعذر التحميل. أعد المحاولة.", retry: "إعادة المحاولة", loading: "جارٍ التحميل...",
    address: "عنوان الداشبورد غير مضبوط، ولن يتمكن كلود من الاتصال به. اطلب من المسؤول عن السيرفر ضبط NEXTAUTH_URL على العنوان العام الذي يبدأ بـ https.",
  },
  EN: {
    subtitle: "Connect your Claude account once, then tell it what you finished and it records it in Client follow-up under your name.",
    link: "Connection link", linkHint: "Copy this link. You need it in step 3.", copyLink: "Copy link", copied: "Copied", open: "Open Claude's connectors page",
    steps: "How to connect", connected: "Claude is connected to your account", notConnected: "Claude is not connected to your account yet", disconnect: "Disconnect Claude",
    list: ["Open Claude's connectors page with the account you use for work.", "Click Add, then Add custom connector.", "Paste the link, then click Continue. If you see Sign-in method, choose OAuth.", "Click Add, then Connect if it appears.", "Sign in with your dashboard account and approve."],
    examples: "What can you tell Claude once connected?", exampleTeam: ["We finished the client's event coverage", "What is left for this client this month?", "Add a note on the reels: waiting for the client's material"], exampleHr: "Here is a client invoice, add its items to Client follow-up",
    automatic: "Posts and reports are counted automatically, so there is no need to tell Claude about them.", error: "Could not load. Try again.", retry: "Try again", loading: "Loading...",
    address: "The dashboard's address is not set, so Claude cannot reach it. Ask whoever runs the server to set NEXTAUTH_URL to the public address starting with https.",
  },
};

export function ConnectClaude({ arabic, userId, canManage }: { arabic: boolean; userId: string; canManage: boolean }) {
  const t = copy[arabic ? "AR" : "EN"];
  const [connection, setConnection] = useState<{ url: string; connected: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const response = await fetch("/api/claude-connection");
      if (!response.ok) throw new Error("CLAUDE_CONNECTION_LOAD_FAILED");
      setConnection((await response.json()) as { url: string; connected: boolean });
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    void load();
    // Connecting happens in another tab; show the result on return.
    const onFocus = () => void load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);

  const copyLink = async () => {
    link.current?.select();
    try {
      await navigator.clipboard.writeText(connection!.url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Clipboard blocked: the link stays selected for a manual copy.
    }
  };
  const disconnect = async () => {
    setBusy(true);
    const response = await fetch("/api/users", { method: "DELETE", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id: userId }) }).catch(() => null);
    if (response?.ok) await load();
    else setFailed(true);
    setBusy(false);
  };

  return (
    <>
      <p className="connect-intro">{t.subtitle}</p>
      {failed && <p className="client-error" role="alert">{t.error} <button className="btn quiet compact" onClick={() => void load()}>{t.retry}</button></p>}
      {!connection ? !failed && <p className="account-empty">{t.loading}</p> : (
        <div className="connect-claude">
          <section className="card">
            <div className={`connect-status ${connection.connected ? "on" : ""}`}>
              <span>{connection.connected ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}{connection.connected ? t.connected : t.notConnected}</span>
              {connection.connected && <button className="btn quiet compact" disabled={busy} onClick={() => void disconnect()}>{t.disconnect}</button>}
            </div>
            <h2>{t.link}</h2>
            {connection.url.startsWith("https://") ? (
              <>
                <p>{t.linkHint}</p>
                <div className="connect-link">
                  <input ref={link} readOnly dir="ltr" aria-label={t.link} value={connection.url} onFocus={(event) => event.target.select()} />
                  <button className="btn primary" onClick={() => void copyLink()}>{copied ? <CheckCircle2 size={16} /> : <CopyIcon size={16} />}<span aria-live="polite">{copied ? t.copied : t.copyLink}</span></button>
                </div>
              </>
            ) : <p className="followup-warning"><AlertCircle size={14} />{t.address}</p>}
          </section>
          <section className="card">
            <h2>{t.steps}</h2>
            <ol>{t.list.map((step) => <li key={step}>{step}</li>)}</ol>
            <a className="btn quiet" href={CONNECTORS_PAGE} target="_blank" rel="noreferrer"><ExternalLink size={15} />{t.open}</a>
          </section>
          <section className="card">
            <h2>{t.examples}</h2>
            <ul>{[...t.exampleTeam, ...(canManage ? [t.exampleHr] : [])].map((example) => <li key={example}>{example}</li>)}</ul>
            <p>{t.automatic}</p>
          </section>
        </div>
      )}
    </>
  );
}
