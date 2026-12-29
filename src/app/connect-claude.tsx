"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Copy as CopyIcon, ExternalLink } from "lucide-react";

const CONNECTORS_PAGE = "https://claude.ai/customize/connectors";

const copy = {
  AR: {
    subtitle: "اربط حسابك في كلود مرة واحدة، ثم اطلب منه ما تعمله في الداشبورد: متابعة العملاء والتقارير والإعلانات والعملاء وحساباتهم.",
    link: "رابط الربط", linkHint: "انسخ هذا الرابط، ستحتاج إليه في الخطوة الثالثة.", copyLink: "نسخ الرابط", copied: "تم النسخ", open: "فتح صفحة الروابط في كلود",
    steps: "خطوات الربط", connected: "كلود مربوط بحسابك", notConnected: "كلود غير مربوط بحسابك بعد", disconnect: "فصل كلود",
    outdated: "ربطك الحالي يشمل متابعة العملاء فقط. ليعمل كلود على التقارير والإعلانات والعملاء أيضًا، اضغط فصل كلود، ثم أعد الربط من كلود ووافق.",
    caution: "كلود يعمل بحسابك وصلاحياتك، وهو موجَّه بأن يسألك قبل أي حذف. اقرأ ما سيحذفه قبل أن توافق.",
    list: ["افتح صفحة الروابط في كلود بحسابك الذي تستخدمه في العمل.", "اضغط Add، ثم Add custom connector.", "الصق الرابط، ثم اضغط Continue. إذا ظهر خيار Sign-in method فاختر OAuth.", "اضغط Add، ثم Connect إذا ظهر لك.", "سجّل الدخول بحسابك في الداشبورد، ثم اضغط موافقة."],
    abilities: "ماذا يستطيع كلود؟",
    can: [
      ["متابعة العملاء", "يعرض ما أُنجز وما بقي، ويسجل البنود المنجزة باسمك، ويكتب الملاحظات."],
      ["التقارير", "ينشئها وينسخها ويعدلها ويحدّث أرقامها ويعتمدها، ويحذف غير المعتمد منها، ويعطيك رابط التقرير PDF."],
      ["الإعلانات", "يعرض الصرف والنتائج، ويضيف الإعلانات اليدوية ويعدلها ويحذفها، ويحدد الميزانية الشهرية، ويعطيك رابط تقرير الشهر PDF."],
      ["العملاء", "يضيفهم ويؤرشفهم ويغيّر شعاراتهم ويزامن بياناتهم، ويحذف المؤرشف منهم نهائيًا."],
      ["حسابات العملاء", "يربط حسابات إنستغرام وفيسبوك وحساب الإعلانات بالعميل، ويلغي ربطها."],
    ],
    canHr: ["الاتفاقات", "يضيف اتفاقات العملاء ويعدلها."],
    cannot: "لا يستطيع إدارة المستخدمين أو الإعدادات، ولا تشغيل إعلان في Meta أو إيقافه.",
    examples: "ماذا تكتب لكلود بعد الربط؟", exampleTeam: ["خلصنا تغطية فعالية العميل", "ماذا بقي للعميل هذا الشهر؟", "أنشئ تقرير الشهر الماضي لهذا العميل واكتب مسودة التوصيات", "كم صرفنا على إعلانات العميل هذا الشهر؟"], exampleHr: "هذه فاتورة عميل، أضف بنودها إلى متابعة العملاء",
    automatic: "المنشورات والتقارير تُحسب تلقائيًا، ولا تحتاج إلى أن تكتبها لكلود.", error: "تعذر التحميل. أعد المحاولة.", retry: "إعادة المحاولة", loading: "جارٍ التحميل...",
    address: "عنوان الداشبورد غير مضبوط، ولن يتمكن كلود من الاتصال به. اطلب من المسؤول عن السيرفر ضبط NEXTAUTH_URL على العنوان العام الذي يبدأ بـ https.",
  },
  EN: {
    subtitle: "Connect your Claude account once, then ask it for what you do in the dashboard: client follow-up, reports, ads, clients and their accounts.",
    link: "Connection link", linkHint: "Copy this link. You need it in step 3.", copyLink: "Copy link", copied: "Copied", open: "Open Claude's connectors page",
    steps: "How to connect", connected: "Claude is connected to your account", notConnected: "Claude is not connected to your account yet", disconnect: "Disconnect Claude",
    outdated: "Your current connection covers Client follow-up only. To let Claude work on reports, ads and clients too, press Disconnect Claude, then connect again from Claude and approve.",
    caution: "Claude works with your account and permissions, and is told to ask before deleting anything. Read what it will delete before you agree.",
    list: ["Open Claude's connectors page with the account you use for work.", "Click Add, then Add custom connector.", "Paste the link, then click Continue. If you see Sign-in method, choose OAuth.", "Click Add, then Connect if it appears.", "Sign in with your dashboard account and approve."],
    abilities: "What can Claude do?",
    can: [
      ["Client follow-up", "Shows what is done and what is left, records finished items under your name, and writes notes."],
      ["Reports", "Creates, copies, edits, refreshes and approves them, deletes those not approved, and gives you a link to the PDF."],
      ["Ads", "Shows spend and results, adds, edits and deletes manual ads, sets the monthly budget, and gives you a link to the month's PDF."],
      ["Clients", "Adds and archives them, changes logos, syncs their data, and permanently deletes archived ones."],
      ["Client accounts", "Links Instagram, Facebook and ad accounts to a client, and unlinks them."],
    ],
    canHr: ["Agreements", "Adds and edits client agreements."],
    cannot: "It cannot manage users or settings, or start or stop an ad on Meta.",
    examples: "What can you tell Claude once connected?", exampleTeam: ["We finished the client's event coverage", "What is left for this client this month?", "Create last month's report for this client and draft the recommendations", "How much did we spend on this client's ads this month?"], exampleHr: "Here is a client invoice, add its items to Client follow-up",
    automatic: "Posts and reports are counted automatically, so there is no need to tell Claude about them.", error: "Could not load. Try again.", retry: "Try again", loading: "Loading...",
    address: "The dashboard's address is not set, so Claude cannot reach it. Ask whoever runs the server to set NEXTAUTH_URL to the public address starting with https.",
  },
};

export function ConnectClaude({ arabic, userId, canManage }: { arabic: boolean; userId: string; canManage: boolean }) {
  const t = copy[arabic ? "AR" : "EN"];
  const [connection, setConnection] = useState<{ url: string; connected: boolean; outdated: boolean } | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const link = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const response = await fetch("/api/claude-connection");
      if (!response.ok) throw new Error("CLAUDE_CONNECTION_LOAD_FAILED");
      setConnection((await response.json()) as { url: string; connected: boolean; outdated: boolean });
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
            {connection.outdated && <p className="followup-warning"><AlertCircle size={14} />{t.outdated}</p>}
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
            <h2>{t.abilities}</h2>
            <dl>{[...t.can, ...(canManage ? [t.canHr] : [])].map(([area, ability]) => <div key={area}><dt>{area}</dt><dd>{ability}</dd></div>)}</dl>
            <p>{t.cannot}</p>
            <p>{t.caution}</p>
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
