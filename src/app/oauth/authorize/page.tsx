import { cookies } from "next/headers";
import { canManageAgreements } from "@/lib/access";
import { CLAUDE_CALLBACK, connectionQuery, parseConnectionRequest } from "@/lib/claude-oauth";
import { getSessionUser } from "@/lib/session";
import { ConnectSignIn } from "./sign-in";

export const metadata = { title: "ربط كلود | Kaan" };

/** Where Claude sends an employee to connect their account: sign in, see what Claude may do, approve. */
export default async function AuthorizePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === "string") params.set(key, value);
  const connection = parseConnectionRequest(params);
  const user = connection && await getSessionUser({ cookies: await cookies() });
  const query = connection && connectionQuery(connection);
  return (
    <main className="auth-shell" dir="rtl">
      <section className="auth-card">
        <div className="brand auth-brand"><img src="/Kaan-orange-logo.png" alt="KAAN Achievement Reports" className="brand-logo" /></div>
        {!query ? (
          <>
            <h1>الرابط غير صالح</h1>
            <p>ارجعي لكلود واضغطي ربط من جديد.</p>
          </>
        ) : !user ? (
          <>
            <h1>ربط كلود بالداشبورد</h1>
            <p>سجّلي الدخول بحسابك في الداشبورد أولاً.</p>
            <ConnectSignIn googleHref={`/api/oauth/google?${query}`} googleFailed={params.get("google") === "error"} />
          </>
        ) : (
          <>
            <h1>ربط كلود بالداشبورد</h1>
            <p>بحساب <b>{user.name ?? user.email}</b></p>
            <ul className="connect-lines">
              <li>متابعة العملاء: يعرض الاتفاقات، ويسجل البنود المنجزة باسمك، ويكتب الملاحظات.</li>
              {canManageAgreements(user) && <li>الاتفاقات: يضيف اتفاقات العملاء ويعدلها.</li>}
              <li>التقارير: ينشئها ويعدلها ويحدّث بياناتها ويعتمدها، ويحذف غير المعتمد منها.</li>
              <li>الإعلانات: يعرضها، ويضيف الإعلانات اليدوية ويعدلها ويحذفها، ويحدد الميزانية الشهرية.</li>
              <li>العملاء: يضيفهم ويؤرشفهم، ويحذف المؤرشف منهم نهائيًا، ويعيّن حساباتهم ويزامن بياناتهم.</li>
            </ul>
            <form method="post" action="/api/oauth/authorize">
              {[...new URLSearchParams(query)].map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
              <div className="connect-actions">
                <button className="btn primary" name="decision" value="allow">موافقة</button>
                <button className="btn quiet" name="decision" value="deny">إلغاء</button>
              </div>
            </form>
            <p className="connect-host">بعد الموافقة بترجعين إلى <bdi>{new URL(CLAUDE_CALLBACK).hostname}</bdi></p>
          </>
        )}
      </section>
    </main>
  );
}
