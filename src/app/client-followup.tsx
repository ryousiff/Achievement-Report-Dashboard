"use client";

import { type FormEvent, useEffect, useState } from "react";
import { AlertCircle, Check, CheckCircle2, ClipboardList, Copy as CopyIcon, Plus, Save, Settings, Trash2, X } from "lucide-react";
import { renewalDates, type AgreementRecurrence, type AgreementSource } from "@/lib/client-agreements";

type FollowupClient = { id: string; name: string };
type AgreementItem = {
  id: string;
  title: string;
  quantity: number;
  recurrence: AgreementRecurrence;
  source: AgreementSource;
  byPeriod: number[] | null;
  done: number;
  agreed: number;
  remaining: number;
  late: number;
};
type Agreement = {
  id: string;
  title: string;
  invoiceNumber: string | null;
  notes: string | null;
  startDate: string;
  endDate: string;
  client: { id: string; name: string; logoUrl: string | null };
  instagramConnected: boolean;
  instagramSyncedAt: string | null;
  status: "ACTIVE" | "UPCOMING" | "ENDED";
  daysLeft: number;
  periods: Array<{ index: number; start: string; end: string; started: boolean }>;
  items: AgreementItem[];
  agreed: number;
  done: number;
  remaining: number;
  late: number;
};

const copy = {
  AR: {
    title: "متابعة العملاء", subtitle: "على شنو اتفقنا مع كل عميل، وين وصلنا، وشنو باقي.", all: "كل العملاء", client: "العميل", add: "إضافة اتفاق", edit: "تعديل الاتفاق", remove: "حذف",
    loading: "جارٍ التحميل...", loadError: "تعذر تحميل الاتفاقات. أعيدي المحاولة.", saveError: "تعذر الحفظ. أعيدي المحاولة.", empty: "لا يوجد عملاء", emptyHint: "أضيفي عميلاً من صفحة العملاء أولاً.", noAgreement: "ما له اتفاق للحين",
    done: "المنجز", of: "من", remaining: "الباقي", daysLeft: "الأيام الباقية", late: "متأخر", item: "البند", total: "الإجمالي", complete: "مكتمل", ended: "منتهي", upcoming: "لم يبدأ", onTrack: "ماشي",
    invoice: "فاتورة", notConnected: "حساب Instagram غير مربوط، فالمنشورات ما تنحسب لين ينربط من صفحة الحسابات المتصلة.", notSynced: "حساب Instagram مربوط بس ما تمت مزامنته للحين.", synced: "آخر مزامنة لـ Instagram",
    agreementTitle: "اسم الاتفاق", number: "رقم الفاتورة", start: "البداية", end: "النهاية أو التسليم", notes: "ملاحظات", items: "البنود", itemsHint: "اكتبي أي بند مثل ما هو في اتفاق العميل، بدون مبالغ، واختاري شلون يتابع.", quantity: "العدد", repeat: "طريقة المتابعة", source: "ينحسب من",
    tickOnly: "علامة تم (بدون عدد)", monthly: "عدد كل شهر", once: "عدد للمدة كلها", upTo: "حد أقصى إذا طلب العميل", upToShort: "حد أقصى", available: "متاح", tick: "تم", notYet: "لم يتم", renew: "تجديد بنفس البنود", addItem: "إضافة بند", cancel: "إلغاء", save: "حفظ", saving: "جارٍ الحفظ...", close: "إغلاق", more: "زيادة", less: "تنقيص", deleteTitle: "حذف الاتفاق؟", deleteBody: "بينحذف الاتفاق وبنوده والأعداد المسجلة يدوياً. التقارير والمنشورات ما تتأثر.",
  },
  EN: {
    title: "Client follow-up", subtitle: "What we agreed with each client, where we are, and what is left.", all: "All clients", client: "Client", add: "Add agreement", edit: "Edit agreement", remove: "Delete",
    loading: "Loading...", loadError: "Could not load agreements. Try again.", saveError: "Could not save. Try again.", empty: "No clients", emptyHint: "Add a client from the Clients page first.", noAgreement: "No agreement yet",
    done: "Done", of: "of", remaining: "Left", daysLeft: "Days left", late: "Late", item: "Item", total: "Total", complete: "Complete", ended: "Ended", upcoming: "Not started", onTrack: "On track",
    invoice: "Invoice", notConnected: "Instagram is not connected, so posts are not counted until it is linked from Connected accounts.", notSynced: "Instagram is connected but has not synced yet.", synced: "Last Instagram sync",
    agreementTitle: "Agreement name", number: "Invoice number", start: "Start", end: "End or delivery", notes: "Notes", items: "Items", itemsHint: "Write any item as the client agreed it, without prices, and choose how to track it.", quantity: "Quantity", repeat: "How to track", source: "Counted from",
    tickOnly: "Done mark (no quantity)", monthly: "Quantity every month", once: "Quantity for the whole period", upTo: "Up to, if the client asks", upToShort: "Up to", available: "available", tick: "Done", notYet: "Not done", renew: "Renew with the same items", addItem: "Add item", cancel: "Cancel", save: "Save", saving: "Saving...", close: "Close", more: "Increase", less: "Decrease", deleteTitle: "Delete agreement?", deleteBody: "The agreement, its items and manual counts will be deleted. Reports and posts are not affected.",
  },
};
type Copy = (typeof copy)["AR"];

const sourceLabels: Record<"AR" | "EN", Record<AgreementSource, string>> = {
  AR: { INSTAGRAM_POST: "كل منشورات Instagram", INSTAGRAM_STILL: "صور وتصاميم وكاروسيل", INSTAGRAM_IMAGE: "تصاميم Instagram", INSTAGRAM_CAROUSEL: "كاروسيل Instagram", INSTAGRAM_VIDEO: "ريلز Instagram", REPORT: "التقارير المعتمدة", MANUAL: "يسجله الموظف" },
  EN: { INSTAGRAM_POST: "All Instagram posts", INSTAGRAM_STILL: "Images and carousels", INSTAGRAM_IMAGE: "Instagram images", INSTAGRAM_CAROUSEL: "Instagram carousels", INSTAGRAM_VIDEO: "Instagram reels", REPORT: "Approved reports", MANUAL: "Logged by staff" },
};

function formatDay(value: string, arabic: boolean, options: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString(arabic ? "ar-BH-u-nu-latn" : "en-GB", { timeZone: "UTC", ...options });
}

export function ClientFollowup({ clients, arabic }: { clients: FollowupClient[]; arabic: boolean }) {
  const t = copy[arabic ? "AR" : "EN"];
  const [agreements, setAgreements] = useState<Agreement[] | null>(null);
  const [clientId, setClientId] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Agreement | { newFor: string } | { renew: Agreement } | null>(null);
  const [deleting, setDeleting] = useState<Agreement | null>(null);
  const [busy, setBusy] = useState(false);

  const load = async () => {
    try {
      const response = await fetch("/api/agreements");
      if (!response.ok) throw new Error("AGREEMENTS_LOAD_FAILED");
      setAgreements(((await response.json()) as { agreements: Agreement[] }).agreements);
      setError("");
    } catch {
      setError(t.loadError);
    }
  };
  useEffect(() => {
    void load();
  }, []);

  const send = async (url: string, method: string, body?: unknown) => {
    setBusy(true);
    try {
      const response = await fetch(url, { method, ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}) });
      if (!response.ok) throw new Error("AGREEMENT_SAVE_FAILED");
      await load();
    } catch {
      setError(t.saveError);
    } finally {
      setBusy(false);
    }
  };

  const shown = (agreements ?? [])
    .filter((agreement) => !clientId || agreement.client.id === clientId)
    .sort((a, b) => Number(a.status === "ENDED") - Number(b.status === "ENDED"));

  // The clients page owns the client list: everyone active there shows up here, agreement or not.
  const withoutAgreement = clients.filter((client) => (!clientId || client.id === clientId) && !agreements?.some((agreement) => agreement.client.id === client.id));

  return (
    <>
      <section className="hero">
        <div>
          <h1>{t.title}</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="actions">
          <select className="followup-filter" aria-label={t.client} value={clientId} onChange={(event) => setClientId(event.target.value)}>
            <option value="">{t.all}</option>
            {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
          </select>
          <button className="btn primary" disabled={clients.length === 0} onClick={() => setEditing({ newFor: clientId })}>
            <Plus size={16} />
            {t.add}
          </button>
        </div>
      </section>
      {error && <p className="client-error" role="alert">{error}</p>}
      {!agreements ? (
        !error && <p className="account-empty">{t.loading}</p>
      ) : shown.length + withoutAgreement.length === 0 ? (
        <div className="empty-template">
          <div>
            <ClipboardList size={30} />
            <strong>{t.empty}</strong>
            <span>{t.emptyHint}</span>
          </div>
        </div>
      ) : (
        <div className="followup-list">
          {shown.map((agreement) => (
            <AgreementCard
              key={agreement.id}
              agreement={agreement}
              arabic={arabic}
              t={t}
              busy={busy}
              onEdit={() => setEditing(agreement)}
              onRenew={() => setEditing({ renew: agreement })}
              onDelete={() => setDeleting(agreement)}
              onProgress={(itemId, periodIndex, done) => void send(`/api/agreements/${agreement.id}/progress`, "PUT", { itemId, periodIndex, done })}
            />
          ))}
          {withoutAgreement.map((client) => (
            <section className="card followup-pending" key={client.id}>
              <div>
                <b>{client.name}</b>
                <small>{t.noAgreement}</small>
              </div>
              <button className="btn quiet compact" onClick={() => setEditing({ newFor: client.id })}><Plus size={14} />{t.add}</button>
            </section>
          ))}
        </div>
      )}
      {editing && (
        <AgreementModal
          agreement={"id" in editing ? editing : null}
          renewFrom={"renew" in editing ? editing.renew : null}
          clients={clients}
          defaultClientId={"newFor" in editing ? editing.newFor : ""}
          arabic={arabic}
          t={t}
          onClose={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await load();
          }}
        />
      )}
      {deleting && (
        <div className="modal-backdrop approval-dialog-backdrop" role="dialog" aria-modal="true" aria-labelledby="followup-delete-title">
          <section className="card approval-dialog">
            <h2 id="followup-delete-title">{t.deleteTitle}</h2>
            <p><b>{deleting.client.name} · {deleting.title}</b><br />{t.deleteBody}</p>
            <div className="approval-dialog-actions">
              <button className="btn quiet" onClick={() => setDeleting(null)}>{t.cancel}</button>
              <button className="btn danger" onClick={() => { setDeleting(null); void send(`/api/agreements/${deleting.id}`, "DELETE"); }}>{t.remove}</button>
            </div>
          </section>
        </div>
      )}
    </>
  );
}

function AgreementCard({ agreement, arabic, t, busy, onEdit, onRenew, onDelete, onProgress }: {
  agreement: Agreement;
  arabic: boolean;
  t: Copy;
  busy: boolean;
  onEdit: () => void;
  onRenew: () => void;
  onDelete: () => void;
  onProgress: (itemId: string, periodIndex: number, done: number) => void;
}) {
  const complete = agreement.remaining === 0;
  const badge = complete
    ? { className: "good", label: t.complete }
    : agreement.late > 0
      ? { className: "late", label: `${t.late} ${agreement.late}` }
      : { className: agreement.status === "ACTIVE" ? "good" : "", label: agreement.status === "ENDED" ? t.ended : agreement.status === "UPCOMING" ? t.upcoming : t.onTrack };
  const usesInstagram = agreement.items.some((item) => item.source.startsWith("INSTAGRAM"));
  const range = [agreement.startDate, agreement.endDate].map((date) => formatDay(date, arabic, { day: "numeric", month: "long", year: "numeric" })).join(" – ");
  const monthLabel = (start: string) => formatDay(start, arabic, start.endsWith("-01") ? { month: "long" } : { day: "numeric", month: "short" });
  // One month or a one-off job needs no month columns: the total says it all.
  const periods = agreement.periods.length > 1 && agreement.items.some((item) => item.byPeriod) ? agreement.periods : [];
  const columns = `minmax(190px, 2fr) ${periods.length ? `repeat(${periods.length}, minmax(92px, 1fr))` : ""} minmax(120px, 1.2fr) 80px`;
  const counter = (item: AgreementItem, periodIndex: number, value: number, target: number) => item.source === "MANUAL" && target === 1 ? (
    <button className={`followup-tick ${value ? "full" : ""}`} disabled={busy} aria-pressed={value > 0} aria-label={`${t.tick}: ${item.title}`} onClick={() => onProgress(item.id, periodIndex, value ? 0 : 1)}>
      {value > 0 && <Check size={13} />}{value ? t.tick : t.notYet}
    </button>
  ) : (
    <span className="followup-count">
      {item.source === "MANUAL" && <button className="mini" disabled={busy || value === 0} aria-label={`${t.less}: ${item.title}`} onClick={() => onProgress(item.id, periodIndex, value - 1)}>−</button>}
      <bdi dir="ltr" className={value >= target ? "full" : ""}><b>{value}</b> / {target}</bdi>
      {item.source === "MANUAL" && <button className="mini" disabled={busy} aria-label={`${t.more}: ${item.title}`} onClick={() => onProgress(item.id, periodIndex, value + 1)}>+</button>}
    </span>
  );
  return (
    <section className="card followup-card">
      <div className="card-title">
        <div>
          <h2>{agreement.client.name} <span className={`followup-badge ${badge.className}`}>{badge.className === "late" ? <AlertCircle size={12} /> : complete ? <CheckCircle2 size={12} /> : null}{badge.label}</span></h2>
          <p>{agreement.title}{agreement.invoiceNumber && <> · {t.invoice} <bdi>{agreement.invoiceNumber}</bdi></>} · {range}</p>
        </div>
        <div className="followup-actions">
          <button className="mini" aria-label={t.renew} title={t.renew} onClick={onRenew}><CopyIcon size={14} /></button>
          <button className="mini" aria-label={t.edit} title={t.edit} onClick={onEdit}><Settings size={14} /></button>
          <button className="mini danger" aria-label={t.remove} title={t.remove} onClick={onDelete}><Trash2 size={14} /></button>
        </div>
      </div>
      <div className="followup-summary">
        <div className="ad-budget-card"><span>{t.done}</span><strong>{agreement.done} {t.of} {agreement.agreed}</strong></div>
        <div className="ad-budget-card"><span>{t.remaining}</span><strong>{agreement.remaining}</strong></div>
        <div className="ad-budget-card"><span>{t.daysLeft}</span><strong>{agreement.status === "ENDED" ? t.ended : agreement.daysLeft}</strong></div>
      </div>
      <div className="ad-budget-progress-track" role="progressbar" aria-label={t.done} aria-valuemin={0} aria-valuemax={agreement.agreed} aria-valuenow={agreement.done}>
        <div className="ad-budget-progress-fill" style={{ width: `${agreement.agreed ? (agreement.done / agreement.agreed) * 100 : 100}%` }} />
      </div>
      {usesInstagram && !agreement.instagramConnected && <p className="followup-warning"><AlertCircle size={14} />{t.notConnected}</p>}
      {usesInstagram && agreement.instagramConnected && !agreement.instagramSyncedAt && <p className="followup-warning"><AlertCircle size={14} />{t.notSynced}</p>}
      <div className="followup-table" role="table">
        <div className="followup-row followup-head" role="row" style={{ gridTemplateColumns: columns }}>
          <span role="columnheader">{t.item}</span>
          {periods.map((period) => <span role="columnheader" key={period.index}>{monthLabel(period.start)}</span>)}
          <span role="columnheader">{t.total}</span>
          <span role="columnheader">{t.remaining}</span>
        </div>
        {agreement.items.map((item) => (
          <div className="followup-row" role="row" key={item.id} style={{ gridTemplateColumns: columns }}>
            <span role="cell"><b>{item.title}</b><small>{item.recurrence === "UP_TO" && `${t.upToShort} · `}{sourceLabels[arabic ? "AR" : "EN"][item.source]}</small></span>
            {periods.map((period) => (
              <span role="cell" key={period.index}>
                {item.byPeriod && period.started ? counter(item, period.index, item.byPeriod[period.index], item.quantity) : <i>{item.byPeriod ? <bdi dir="ltr">0 / {item.quantity}</bdi> : "—"}</i>}
              </span>
            ))}
            <span role="cell">{item.byPeriod && periods.length ? <bdi dir="ltr" className={item.remaining === 0 ? "full" : ""}><b>{item.done}</b> / {item.agreed}</bdi> : counter(item, item.byPeriod ? 0 : -1, item.done, item.agreed)}</span>
            <span role="cell" className={item.late > 0 ? "late" : ""}>{item.recurrence === "UP_TO" ? <i>{item.remaining} {t.available}</i> : <b>{item.remaining}</b>}</span>
          </div>
        ))}
      </div>
      {agreement.notes && <p className="followup-notes">{agreement.notes}</p>}
      {usesInstagram && agreement.instagramSyncedAt && <small className="followup-sync">{t.synced}: <bdi>{new Date(agreement.instagramSyncedAt).toLocaleString(arabic ? "ar-BH-u-nu-latn" : "en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</bdi></small>}
    </section>
  );
}

// A plain done mark is stored as one manual delivery for the whole agreement.
type Tracking = AgreementRecurrence | "TICK";
type DraftItem = { key: number; id?: string; title: string; quantity: string; tracking: Tracking; source: AgreementSource };
const isTick = (item: AgreementItem) => item.source === "MANUAL" && item.recurrence === "TOTAL" && item.quantity === 1;
let nextKey = 0;
const blankItem = (): DraftItem => ({ key: nextKey++, title: "", quantity: "1", tracking: "TICK", source: "MANUAL" });

function AgreementModal({ agreement, renewFrom, clients, defaultClientId, arabic, t, onClose, onSaved }: {
  agreement: Agreement | null;
  renewFrom: Agreement | null;
  clients: FollowupClient[];
  defaultClientId: string;
  arabic: boolean;
  t: Copy;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const source = agreement ?? renewFrom;
  const renewal = renewFrom && renewalDates(new Date(renewFrom.startDate), new Date(renewFrom.endDate));
  const [form, setForm] = useState({
    clientId: source?.client.id ?? defaultClientId,
    title: source?.title ?? "",
    invoiceNumber: agreement?.invoiceNumber ?? "",
    startDate: renewal?.start.toISOString().slice(0, 10) ?? agreement?.startDate ?? "",
    endDate: renewal?.end.toISOString().slice(0, 10) ?? agreement?.endDate ?? "",
    notes: source?.notes ?? "",
  });
  const [items, setItems] = useState<DraftItem[]>(() => source
    ? source.items.map((item) => ({ key: nextKey++, ...(agreement ? { id: item.id } : {}), title: item.title, quantity: String(item.quantity), tracking: isTick(item) ? "TICK" as const : item.recurrence, source: item.source }))
    : [blankItem()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = (field: keyof typeof form) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [field]: event.target.value }));
  const change = (key: number, patch: Partial<DraftItem>) => setItems((current) => current.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const response = await fetch(agreement ? `/api/agreements/${agreement.id}` : "/api/agreements", {
        method: agreement ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, items: items.map(({ key: _key, tracking, ...item }) => tracking === "TICK" ? { ...item, quantity: 1, recurrence: "TOTAL", source: "MANUAL" } : { ...item, recurrence: tracking }) }),
      });
      if (response.ok) return await onSaved();
      const data = (await response.json().catch(() => ({}))) as { error?: string };
      setError(data.error ?? t.saveError);
    } catch {
      setError(t.saveError);
    } finally {
      setSaving(false);
    }
  };
  const labels = sourceLabels[arabic ? "AR" : "EN"];
  return (
    <div className="modal-backdrop" role="presentation">
      <form className="card sponsored-ad-modal followup-modal" role="dialog" aria-modal="true" aria-labelledby="followup-modal-title" onSubmit={(event) => void save(event)}>
        <div className="modal-head">
          <h2 id="followup-modal-title">{agreement ? t.edit : renewFrom ? t.renew : t.add}</h2>
          <button type="button" className="mini" aria-label={t.close} onClick={onClose}><X size={17} /></button>
        </div>
        <div className="sponsored-ad-form-grid">
          <label>{t.client}
            <select required disabled={Boolean(agreement)} value={form.clientId} onChange={set("clientId")}>
              <option value="" />
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </label>
          <label>{t.agreementTitle}<input required maxLength={160} value={form.title} onChange={set("title")} /></label>
          <label>{t.start}<input required type="date" value={form.startDate} onChange={set("startDate")} /></label>
          <label>{t.end}<input required type="date" min={form.startDate} value={form.endDate} onChange={set("endDate")} /></label>
          <label>{t.number}<input maxLength={60} value={form.invoiceNumber} onChange={set("invoiceNumber")} /></label>
          <label className="followup-notes-field">{t.notes}<textarea rows={3} maxLength={2000} value={form.notes} onChange={set("notes")} /></label>
        </div>
        <div className="followup-items">
          <h3>{t.items}</h3>
          <p>{t.itemsHint}</p>
          {items.map((item) => (
            <div className="followup-item-fields" key={item.key}>
              <input required maxLength={160} aria-label={t.item} placeholder={t.item} value={item.title} onChange={(event) => change(item.key, { title: event.target.value })} />
              <select aria-label={t.repeat} value={item.tracking} onChange={(event) => change(item.key, { tracking: event.target.value as Tracking })}>
                <option value="TICK">{t.tickOnly}</option>
                <option value="MONTHLY">{t.monthly}</option>
                <option value="TOTAL">{t.once}</option>
                <option value="UP_TO">{t.upTo}</option>
              </select>
              {item.tracking !== "TICK" && <input required type="number" min={1} max={1000} aria-label={t.quantity} placeholder={t.quantity} value={item.quantity} onChange={(event) => change(item.key, { quantity: event.target.value })} />}
              {item.tracking !== "TICK" && <select aria-label={t.source} value={item.source} onChange={(event) => change(item.key, { source: event.target.value as AgreementSource })}>
                {(Object.keys(labels) as AgreementSource[]).map((source) => <option key={source} value={source}>{labels[source]}</option>)}
              </select>}
              <button type="button" className="mini danger" aria-label={`${t.remove}: ${item.title}`} disabled={items.length === 1} onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))}><Trash2 size={14} /></button>
            </div>
          ))}
          <button type="button" className="btn quiet compact" onClick={() => setItems((current) => [...current, blankItem()])}><Plus size={14} />{t.addItem}</button>
        </div>
        {error && <small className="client-error" role="alert">{error}</small>}
        <div className="modal-actions">
          <span />
          <div>
            <button type="button" className="btn quiet" onClick={onClose}>{t.cancel}</button>
            <button className="btn primary" disabled={saving}><Save size={16} />{saving ? t.saving : t.save}</button>
          </div>
        </div>
      </form>
    </div>
  );
}
