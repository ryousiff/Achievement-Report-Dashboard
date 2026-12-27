"use client";

import { Fragment, type FormEvent, type KeyboardEvent, useEffect, useRef, useState } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, Check, CheckCircle2, ChevronDown, ClipboardList, ChevronLeft, ChevronRight, Pencil, Plus, RefreshCw, Save, Trash2, Users, X, Zap } from "lucide-react";
import { agreementPeriods, MAX_ITEM_NOTES, renewalDates, type AgreementRecurrence, type AgreementSource } from "@/lib/client-agreements";

type FollowupClient = { id: string; name: string; logoUrl?: string | null };
type AgreementItem = {
  id: string;
  title: string;
  notes: string | null;
  quantity: number;
  recurrence: AgreementRecurrence;
  source: AgreementSource;
  byPeriod: number[] | null;
  done: number;
  agreed: number;
  remaining: number;
  late: number;
  confirm: { periodIndex: number; value: number; target: number; nearEnd: boolean } | null;
  updatedAt: string | null;
  updatedBy: string | null;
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
    title: "متابعة العملاء", subtitle: "اختاري العميل لعرض اتفاقه، وما أُنجز، وما بقي.", all: "كل العملاء", client: "العميل", add: "إضافة اتفاق", edit: "تعديل الاتفاق", remove: "حذف",
    loading: "جارٍ التحميل...", loadError: "تعذر تحميل الاتفاقات. أعيدي المحاولة.", saveError: "تعذر الحفظ. أعيدي المحاولة.", empty: "لا يوجد عملاء", emptyHint: "أضيفي عميلاً من صفحة العملاء أولاً.", noAgreement: "لا يوجد اتفاق بعد", noAgreementHint: "أضيفي بنود الاتفاق ليبدأ الحساب.", noAgreementTeam: "يضيف الـHR بنود الاتفاق ثم يبدأ الحساب.", clientSubtitle: "اتفاقات العميل، وما أُنجز، وما بقي.", search: "ابحثي عن عميل", noResults: "لا يوجد عميل مطابق",
    done: "المنجز", of: "من", remaining: "الباقي", daysLeft: "الأيام الباقية", late: "متأخر", item: "البند", total: "الإجمالي", complete: "مكتمل", ended: "منتهي", upcoming: "لم يبدأ", onTrack: "يسير حسب الاتفاق",
    invoice: "فاتورة", notConnected: "حساب Instagram غير مربوط، ولن تُحسب المنشورات حتى يُربط من صفحة الحسابات المتصلة.", notSynced: "حساب Instagram مربوط، لكن لم تتم مزامنته بعد.", synced: "آخر مزامنة لـ Instagram",
    agreementTitle: "اسم الاتفاق", number: "رقم الفاتورة", start: "البداية", end: "النهاية أو التسليم", notes: "ملاحظات", items: "البنود", itemsHint: "اكتبي البند كما هو في الاتفاق، بدون مبالغ. السطر تحت كل بند يوضح ما سيُحسب.", quantity: "العدد", repeat: "كيف يُتابَع؟", source: "من أين يُحسب؟",
    tickOnly: "علامة تم (بدون عدد)", monthly: "عدد كل شهر", once: "عدد للمدة كلها", upTo: "حد أقصى إذا طلب العميل", upToShort: "حد أقصى", available: "متاح", confirmTitle: "يحتاج تأكيد", confirmHint: "هل انتهت هذه البنود؟ لم يحدّثها أحد منذ فترة.", stillOpen: "لم ينتهِ بعد", addOne: "أُنجز واحد", nearEnd: "اقتربت نهاية المدة", overdue: "انتهت المدة", updated: "آخر تحديث", never: "لم يُسجَّل عليه شيء بعد", tick: "تم", notYet: "لم يتم", renew: "تجديد بنفس البنود", renewShort: "تجديد", editShort: "تعديل", filterAll: "الكل", filterLate: "متأخر", filterConfirm: "يحتاج تأكيد", doneCount: "أُنجز", left: "باقي", automatic: "يُحسب تلقائيًا", automaticHint: "لا يحتاج إلى تسجيل", manual: "يسجّله الموظف", manualHint: "سجّليه عند الإنجاز", waiting: "بانتظار التأكيد أعلاه", addNote: "إضافة ملاحظة", editNote: "تعديل الملاحظة", itemNote: "ملاحظة على البند (اختياري)", addItem: "إضافة بند", cancel: "إلغاء", save: "حفظ", saving: "جارٍ الحفظ...", close: "إغلاق", more: "زيادة", less: "تنقيص", deleteTitle: "حذف الاتفاق؟", deleteBody: "سيُحذف الاتفاق وبنوده والأعداد المسجلة يدويًا. لن تتأثر التقارير والمنشورات.",
  },
  EN: {
    title: "Client follow-up", subtitle: "Choose a client to see their agreement, where we are, and what is left.", all: "All clients", client: "Client", add: "Add agreement", edit: "Edit agreement", remove: "Delete",
    loading: "Loading...", loadError: "Could not load agreements. Try again.", saveError: "Could not save. Try again.", empty: "No clients", emptyHint: "Add a client from the Clients page first.", noAgreement: "No agreement yet", noAgreementHint: "Add the agreed items to start tracking.", noAgreementTeam: "HR adds the agreed items, then tracking starts.", clientSubtitle: "This client's agreements, where we are, and what is left.", search: "Search clients", noResults: "No client by that name",
    done: "Done", of: "of", remaining: "Left", daysLeft: "Days left", late: "Late", item: "Item", total: "Total", complete: "Complete", ended: "Ended", upcoming: "Not started", onTrack: "On track",
    invoice: "Invoice", notConnected: "Instagram is not connected, so posts are not counted until it is linked from Connected accounts.", notSynced: "Instagram is connected but has not synced yet.", synced: "Last Instagram sync",
    agreementTitle: "Agreement name", number: "Invoice number", start: "Start", end: "End or delivery", notes: "Notes", items: "Items", itemsHint: "Write the item as agreed, without prices. The line under each item says what will be counted.", quantity: "Quantity", repeat: "How is it tracked?", source: "Counted from",
    tickOnly: "Done mark (no quantity)", monthly: "Quantity every month", once: "Quantity for the whole period", upTo: "Up to, if the client asks", upToShort: "Up to", available: "available", confirmTitle: "Needs confirmation", confirmHint: "Staff-logged items with no recent update. Are they done?", stillOpen: "Still open", addOne: "One more done", nearEnd: "Ending soon", overdue: "Period ended", updated: "Last update", never: "Never updated", tick: "Done", notYet: "Not done", renew: "Renew with the same items", renewShort: "Renew", editShort: "Edit", filterAll: "All", filterLate: "Late", filterConfirm: "Needs confirmation", doneCount: "Done", left: "Left", automatic: "Counted automatically", automaticHint: "nothing to log", manual: "Logged by staff", manualHint: "log it when done", waiting: "Waiting for confirmation above", addNote: "Add a note", editNote: "Edit note", itemNote: "Note about this item (optional)", addItem: "Add item", cancel: "Cancel", save: "Save", saving: "Saving...", close: "Close", more: "Increase", less: "Decrease", deleteTitle: "Delete agreement?", deleteBody: "The agreement, its items and manual counts will be deleted. Reports and posts are not affected.",
  },
};
type Copy = (typeof copy)["AR"];

const sourceLabels: Record<"AR" | "EN", Record<AgreementSource, string>> = {
  AR: { INSTAGRAM_POST: "كل منشورات Instagram", INSTAGRAM_STILL: "صور وتصاميم وكاروسيل", INSTAGRAM_IMAGE: "تصاميم Instagram", INSTAGRAM_CAROUSEL: "كاروسيل Instagram", INSTAGRAM_VIDEO: "ريلز Instagram", REPORT: "التقارير المعتمدة", MANUAL: "يسجله الموظف" },
  EN: { INSTAGRAM_POST: "All Instagram posts", INSTAGRAM_STILL: "Images and carousels", INSTAGRAM_IMAGE: "Instagram images", INSTAGRAM_CAROUSEL: "Instagram carousels", INSTAGRAM_VIDEO: "Instagram reels", REPORT: "Approved reports", MANUAL: "Logged by staff" },
};

/** Where an automatic item's number comes from, as shown under its name. */
const countedFrom: Record<"AR" | "EN", Record<Exclude<AgreementSource, "MANUAL">, string>> = {
  AR: { INSTAGRAM_POST: "من Instagram: كل المنشورات", INSTAGRAM_STILL: "من Instagram: صور وتصاميم وكاروسيل", INSTAGRAM_IMAGE: "من Instagram: تصاميم", INSTAGRAM_CAROUSEL: "من Instagram: كاروسيل", INSTAGRAM_VIDEO: "من Instagram: ريلز", REPORT: "من التقارير المعتمدة" },
  EN: { INSTAGRAM_POST: "From Instagram: all posts", INSTAGRAM_STILL: "From Instagram: images and carousels", INSTAGRAM_IMAGE: "From Instagram: images", INSTAGRAM_CAROUSEL: "From Instagram: carousels", INSTAGRAM_VIDEO: "From Instagram: reels", REPORT: "From approved reports" },
};

/** Counted phrases: Arabic changes the noun with the number. "#" stands for the number. */
const phrases = {
  late: { AR: { one: "عمل متأخر", two: "عملان متأخران", few: "# أعمال متأخرة", many: "# عملًا متأخرًا", other: "# عمل متأخر" }, EN: { one: "1 late", other: "# late" } },
  confirm: { AR: { one: "بند يحتاج تأكيدًا", two: "بندان يحتاجان تأكيدًا", few: "# بنود تحتاج تأكيدًا", many: "# بندًا يحتاج تأكيدًا", other: "# بند يحتاج تأكيدًا" }, EN: { one: "1 to confirm", other: "# to confirm" } },
  daysLeft: { AR: { one: "باقي يوم واحد", two: "باقي يومان", few: "باقي # أيام", many: "باقي # يومًا", other: "باقي # يوم" }, EN: { one: "1 day left", other: "# days left" } },
  months: { AR: { one: "شهر واحد", two: "شهرين", few: "# أشهر", many: "# شهرًا", other: "# شهر" }, EN: { one: "1 month", other: "# months" } },
} satisfies Record<string, Record<"AR" | "EN", Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }>>;
function counted(phrase: keyof typeof phrases, count: number, arabic: boolean) {
  const forms: Partial<Record<Intl.LDMLPluralRule, string>> & { other: string } = phrases[phrase][arabic ? "AR" : "EN"];
  return (forms[new Intl.PluralRules(arabic ? "ar" : "en").select(count)] ?? forms.other).replace("#", String(count));
}

function formatDay(value: string, arabic: boolean, options: Intl.DateTimeFormatOptions) {
  return new Date(value).toLocaleDateString(arabic ? "ar-BH-u-nu-latn" : "en-GB", { timeZone: "UTC", ...options });
}

function lastUpdate(item: AgreementItem, arabic: boolean, t: Copy) {
  if (!item.updatedAt) return t.never;
  const date = new Date(item.updatedAt).toLocaleDateString(arabic ? "ar-BH-u-nu-latn" : "en-GB", { day: "numeric", month: "long" });
  return `${t.updated} ${date}${item.updatedBy ? ` · ${item.updatedBy}` : ""}`;
}

/** One status for a whole agreement, or for everything open with a client. */
function StatusBadge({ status, late, remaining, arabic, t }: { status: Agreement["status"]; late: number; remaining: number; arabic: boolean; t: Copy }) {
  if (remaining === 0) return <span className="followup-badge good"><CheckCircle2 size={12} />{t.complete}</span>;
  if (late > 0) return <span className="followup-badge late"><AlertCircle size={12} />{counted("late", late, arabic)}</span>;
  return <span className={`followup-badge ${status === "ACTIVE" ? "good" : ""}`}>{status === "ENDED" ? t.ended : status === "UPCOMING" ? t.upcoming : t.onTrack}</span>;
}

type ListFilter = "all" | "late" | "confirm";

function ClientList({ clients, search, filter, onFilter, agreementsOf, arabic, t, onSelect }: { clients: FollowupClient[]; search: string; filter: ListFilter; onFilter: (filter: ListFilter) => void; agreementsOf: (clientId: string) => Agreement[]; arabic: boolean; t: Copy; onSelect: (id: string) => void }) {
  const rows = clients
    .filter((client) => client.name.toLowerCase().includes(search.trim().toLowerCase()))
    .map((client) => {
      const all = agreementsOf(client.id);
      // What matters now: running agreements plus ended ones with work still owed.
      const open = all.filter((agreement) => agreement.status === "ACTIVE" || (agreement.status === "ENDED" && agreement.late > 0));
      const current = open.length ? open : all.slice(0, 1);
      const sum = (field: "agreed" | "done" | "remaining" | "late") => current.reduce((total, agreement) => total + agreement[field], 0);
      const active = current.filter((agreement) => agreement.status === "ACTIVE");
      return {
        client,
        current,
        agreed: sum("agreed"),
        done: sum("done"),
        remaining: sum("remaining"),
        late: sum("late"),
        status: active.length ? "ACTIVE" as const : current[0]?.status ?? "ENDED" as const,
        daysLeft: active.length ? Math.min(...active.map((agreement) => agreement.daysLeft)) : null,
        confirm: all.reduce((total, agreement) => total + agreement.items.filter((item) => item.confirm).length, 0),
      };
    })
    .sort((a, b) => Number(b.late > 0) - Number(a.late > 0) || Number(b.confirm > 0) - Number(a.confirm > 0) || Number(b.current.length > 0) - Number(a.current.length > 0) || a.client.name.localeCompare(b.client.name, "ar"));
  const matching = { all: rows, late: rows.filter((row) => row.late > 0), confirm: rows.filter((row) => row.confirm > 0) };
  const labels = { all: t.filterAll, late: t.filterLate, confirm: t.filterConfirm };
  const shown = matching[filter];
  const filters = clients.length > 0 && (
    <div className="followup-filters" role="group">
      {(Object.keys(labels) as ListFilter[]).map((key) => <button key={key} aria-pressed={filter === key} onClick={() => onFilter(key)}>{labels[key]} <bdi>{matching[key].length}</bdi></button>)}
    </div>
  );
  if (shown.length === 0) return (
    <>
      {filters}
      <div className="empty-template">
        <div>
          <Users size={30} />
          <strong>{clients.length ? t.noResults : t.empty}</strong>
          {clients.length === 0 && <span>{t.emptyHint}</span>}
        </div>
      </div>
    </>
  );
  return (
    <>
      {filters}
      <div className="followup-clients">
        {shown.map((row) => (
          <button className="card followup-client" key={row.client.id} onClick={() => onSelect(row.client.id)}>
            <span className="client-avatar">{row.client.logoUrl ? <img src={row.client.logoUrl} alt="" /> : row.client.name.slice(0, 1)}</span>
            <span className="followup-client-name">
              <b>{row.client.name}</b>
              <small>{row.current.length ? row.current.map((agreement) => agreement.title).join(" · ") : t.noAgreement}</small>
            </span>
            {row.current.length > 0 && (
              <>
                <span className="followup-client-progress">
                  <small>{t.doneCount} <b>{row.done}</b> {t.of} {row.agreed}<span>{row.daysLeft !== null ? counted("daysLeft", row.daysLeft, arabic) : row.status === "UPCOMING" ? t.upcoming : t.overdue}</span></small>
                  <span className="ad-budget-progress-track"><span className={`ad-budget-progress-fill ${row.late > 0 ? "late" : ""}`} style={{ width: `${row.agreed ? (row.done / row.agreed) * 100 : 100}%` }} /></span>
                </span>
                <span className="followup-client-badges">
                  <StatusBadge status={row.status} late={row.late} remaining={row.remaining} arabic={arabic} t={t} />
                  {row.confirm > 0 && <span className="followup-badge confirm">{counted("confirm", row.confirm, arabic)}</span>}
                </span>
              </>
            )}
            <span className="followup-client-open">{arabic ? <ChevronLeft size={18} /> : <ChevronRight size={18} />}</span>
          </button>
        ))}
      </div>
    </>
  );
}

export function ClientFollowup({ clients, arabic, canManage, clientId, onSelectClient }: { clients: FollowupClient[]; arabic: boolean; canManage: boolean; clientId: string | null; onSelectClient: (id: string | null) => void }) {
  const t = copy[arabic ? "AR" : "EN"];
  const [agreements, setAgreements] = useState<Agreement[] | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<ListFilter>("all");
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

  /** Returns what went wrong, for the note itself to show, or null once saved. */
  const saveNote = async (agreementId: string, itemId: string, notes: string) => {
    try {
      const response = await fetch(`/api/agreements/${agreementId}/notes`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ itemId, notes }) });
      if (!response.ok) return ((await response.json().catch(() => ({}))) as { error?: string }).error ?? t.saveError;
    } catch {
      return t.saveError;
    }
    await load();
    return null;
  };
  const saveProgress = (agreementId: string, itemId: string, periodIndex: number, done: number) => void send(`/api/agreements/${agreementId}/progress`, "PUT", { itemId, periodIndex, done });
  // The clients page owns the client list: everyone active there shows up here, agreement or not.
  const client = clients.find((entry) => entry.id === clientId) ?? null;
  const statusOrder = { ACTIVE: 0, UPCOMING: 1, ENDED: 2 };
  const clientAgreements = (id: string) => (agreements ?? []).filter((agreement) => agreement.client.id === id).sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
  const shown = client ? clientAgreements(client.id) : [];
  const toConfirm = shown.flatMap((agreement) => agreement.items.flatMap((item) => (item.confirm ? [{ agreement, item, confirm: item.confirm }] : [])));

  return (
    <>
      <section className="hero">
        <div>
          {client && <button className="followup-back" onClick={() => onSelectClient(null)}>{arabic ? <ArrowRight size={15} /> : <ArrowLeft size={15} />}{t.all}</button>}
          <h1>{client?.name ?? t.title}</h1>
          <p>{client ? t.clientSubtitle : t.subtitle}</p>
        </div>
        <div className="actions">
          {client ? canManage && (
            <button className="btn primary" onClick={() => setEditing({ newFor: client.id })}>
              <Plus size={16} />
              {t.add}
            </button>
          ) : (
            <input className="followup-search" type="search" aria-label={t.search} placeholder={t.search} value={search} onChange={(event) => setSearch(event.target.value)} />
          )}
        </div>
      </section>
      {error && <p className="client-error" role="alert">{error}</p>}
      {!agreements ? (
        !error && <p className="account-empty">{t.loading}</p>
      ) : client ? (
        <div className="followup-list">
          {toConfirm.length > 0 && (
            <section className="card followup-confirm">
              <h2><AlertCircle size={17} />{t.confirmTitle} <span>{toConfirm.length}</span></h2>
              <p>{t.confirmHint}</p>
              {toConfirm.map(({ agreement, item, confirm }) => (
                <div className="followup-confirm-row" key={item.id}>
                  <div>
                    <b>{item.title}{confirm.target > 1 && <> <bdi dir="ltr">{confirm.value} / {confirm.target}</bdi></>}</b>
                    <small>{confirm.nearEnd && `${agreement.status === "ENDED" ? t.overdue : t.nearEnd} · `}{lastUpdate(item, arabic, t)}</small>
                  </div>
                  <div className="followup-actions">
                    <button className="btn primary compact" disabled={busy} aria-label={`${confirm.target > 1 ? t.addOne : t.tick}: ${item.title}`} onClick={() => saveProgress(agreement.id, item.id, confirm.periodIndex, confirm.value + 1)}><Check size={14} />{confirm.target > 1 ? t.addOne : t.tick}</button>
                    <button className="btn quiet compact" disabled={busy} aria-label={`${t.stillOpen}: ${item.title}`} onClick={() => saveProgress(agreement.id, item.id, confirm.periodIndex, confirm.value)}>{t.stillOpen}</button>
                  </div>
                </div>
              ))}
            </section>
          )}
          {shown.map((agreement) => (
            <AgreementCard
              key={agreement.id}
              agreement={agreement}
              arabic={arabic}
              t={t}
              busy={busy}
              canManage={canManage}
              onEdit={() => setEditing(agreement)}
              onRenew={() => setEditing({ renew: agreement })}
              onDelete={() => setDeleting(agreement)}
              onProgress={(itemId, periodIndex, done) => saveProgress(agreement.id, itemId, periodIndex, done)}
              onNote={(itemId, notes) => saveNote(agreement.id, itemId, notes)}
            />
          ))}
          {shown.length === 0 && (
            <div className="empty-template">
              <div>
                <ClipboardList size={30} />
                <strong>{t.noAgreement}</strong>
                <span>{canManage ? t.noAgreementHint : t.noAgreementTeam}</span>
              </div>
            </div>
          )}
        </div>
      ) : (
        <ClientList clients={clients} search={search} filter={filter} onFilter={setFilter} agreementsOf={clientAgreements} arabic={arabic} t={t} onSelect={onSelectClient} />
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

/** An item's note, written in place by anyone on the team. */
function ItemNote({ item, t, onSave }: { item: AgreementItem; t: Copy; onSave: (notes: string) => Promise<string | null> }) {
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const close = () => {
    setDraft(null);
    setError("");
  };
  if (draft === null) return (
    <div className="followup-note">
      {item.notes && <p>{item.notes}</p>}
      <button type="button" aria-label={`${item.notes ? t.editNote : t.addNote}: ${item.title}`} onClick={() => setDraft(item.notes ?? "")}>{item.notes ? <Pencil size={12} /> : <><Plus size={12} />{t.addNote}</>}</button>
    </div>
  );
  const save = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    const problem = await onSave(draft);
    setSaving(false);
    if (problem) setError(problem);
    else close();
  };
  return (
    <form className="followup-note-form" onSubmit={(event) => void save(event)}>
      <textarea autoFocus rows={2} maxLength={MAX_ITEM_NOTES} aria-label={`${t.itemNote}: ${item.title}`} value={draft} onChange={(event) => setDraft(event.target.value)} />
      {error && <small className="client-error" role="alert">{error}</small>}
      <div className="followup-actions">
        <button className="btn primary compact" disabled={saving}>{saving ? t.saving : t.save}</button>
        <button type="button" className="btn quiet compact" onClick={close}>{t.cancel}</button>
      </div>
    </form>
  );
}

function AgreementCard({ agreement, arabic, t, busy, canManage, onEdit, onRenew, onDelete, onProgress, onNote }: {
  agreement: Agreement;
  arabic: boolean;
  t: Copy;
  busy: boolean;
  canManage: boolean;
  onEdit: () => void;
  onRenew: () => void;
  onDelete: () => void;
  onProgress: (itemId: string, periodIndex: number, done: number) => void;
  onNote: (itemId: string, notes: string) => Promise<string | null>;
}) {
  const usesInstagram = agreement.items.some((item) => item.source.startsWith("INSTAGRAM"));
  const range = [agreement.startDate, agreement.endDate].map((date) => formatDay(date, arabic, { day: "numeric", month: "long", year: "numeric" })).join(" – ");
  const monthLabel = (start: string) => formatDay(start, arabic, start.endsWith("-01") ? { month: "long" } : { day: "numeric", month: "short" });
  const groups = [
    { title: t.automatic, hint: t.automaticHint, icon: <Zap size={13} />, items: agreement.items.filter((item) => item.source !== "MANUAL") },
    { title: t.manual, hint: t.manualHint, icon: <Check size={14} />, items: agreement.items.filter((item) => item.source === "MANUAL") },
  ];
  // One month or a one-off job needs no month columns: the total says it all.
  const periods = agreement.periods.length > 1 && agreement.items.some((item) => item.byPeriod) ? agreement.periods : [];
  const columns = `minmax(190px, 2fr) ${periods.length ? `repeat(${periods.length}, minmax(92px, 1fr))` : ""} minmax(120px, 1.2fr) 90px`;
  // A done mark that needs confirming is answered in the box above, not in two places.
  const counter = (item: AgreementItem, periodIndex: number, value: number, target: number) => item.source === "MANUAL" && target === 1 ? item.confirm?.periodIndex === periodIndex ? <span className="followup-waiting">{t.waiting}</span> : (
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
          <h2>{agreement.title} <StatusBadge status={agreement.status} late={agreement.late} remaining={agreement.remaining} arabic={arabic} t={t} /></h2>
          <p>{agreement.invoiceNumber && <>{t.invoice} <bdi>{agreement.invoiceNumber}</bdi> · </>}{range}</p>
        </div>
        {canManage && <div className="followup-actions">
          <button className="btn quiet compact" title={t.renew} onClick={onRenew}><RefreshCw size={14} />{t.renewShort}</button>
          <button className="btn quiet compact" title={t.edit} onClick={onEdit}><Pencil size={14} />{t.editShort}</button>
          <button className="mini danger" aria-label={t.remove} title={t.remove} onClick={onDelete}><Trash2 size={14} /></button>
        </div>}
      </div>
      <div className="followup-summary">
        <div className="ad-budget-card"><span>{t.done}</span><strong>{agreement.done} {t.of} {agreement.agreed}</strong></div>
        <div className="ad-budget-card"><span>{t.remaining}</span><strong>{agreement.remaining}</strong></div>
        <div className="ad-budget-card"><span>{t.daysLeft}</span><strong>{agreement.status === "ENDED" ? t.ended : agreement.daysLeft}</strong></div>
      </div>
      <div className="ad-budget-progress-track" role="progressbar" aria-label={t.done} aria-valuemin={0} aria-valuemax={agreement.agreed} aria-valuenow={agreement.done}>
        <div className={`ad-budget-progress-fill ${agreement.late > 0 ? "late" : ""}`} style={{ width: `${agreement.agreed ? (agreement.done / agreement.agreed) * 100 : 100}%` }} />
      </div>
      {usesInstagram && !agreement.instagramConnected && <p className="followup-warning"><AlertCircle size={14} />{t.notConnected}</p>}
      {usesInstagram && agreement.instagramConnected && !agreement.instagramSyncedAt && <p className="followup-warning"><AlertCircle size={14} />{t.notSynced}</p>}
      <div className="followup-table" role="table">
        {periods.length > 0 && (
          <div className="followup-row followup-head" role="row" style={{ gridTemplateColumns: columns }}>
            <span role="columnheader">{t.item}</span>
            {periods.map((period) => <span role="columnheader" key={period.index}>{monthLabel(period.start)}</span>)}
            <span role="columnheader">{t.total}</span>
            <span role="columnheader">{t.remaining}</span>
          </div>
        )}
        {groups.map((group) => group.items.length > 0 && (
          <Fragment key={group.title}>
            <h3 className="followup-group">{group.icon}{group.title} <small>{group.hint}</small></h3>
            {group.items.map((item) => (
              <div className="followup-row" role="row" key={item.id} style={{ gridTemplateColumns: columns }}>
                <span role="cell"><b>{item.title}</b><small>{item.recurrence === "UP_TO" && `${t.upToShort} · `}{item.source === "MANUAL" ? lastUpdate(item, arabic, t) : countedFrom[arabic ? "AR" : "EN"][item.source]}</small><ItemNote item={item} t={t} onSave={(notes) => onNote(item.id, notes)} /></span>
                {periods.map((period) => (
                  <span role="cell" key={period.index}>
                    {item.byPeriod && period.started ? counter(item, period.index, item.byPeriod[period.index], item.quantity) : <i>{item.byPeriod ? <bdi dir="ltr">0 / {item.quantity}</bdi> : "—"}</i>}
                  </span>
                ))}
                <span role="cell">
                  {item.source === "MANUAL" && !(item.byPeriod && periods.length)
                    ? counter(item, item.byPeriod ? 0 : -1, item.done, item.agreed)
                    : (
                      <span className="followup-item-progress">
                        <span><b>{item.done}</b> {t.of} {item.agreed}</span>
                        <span className="ad-budget-progress-track"><span className={`ad-budget-progress-fill ${item.late > 0 ? "late" : ""}`} style={{ width: `${Math.min(100, (item.done / item.agreed) * 100)}%` }} /></span>
                      </span>
                    )}
                </span>
                <span role="cell" className={`followup-left ${item.late > 0 ? "late" : ""}`}>{item.recurrence === "UP_TO" ? <>{item.remaining} {t.available}</> : item.remaining === 0 ? <span className="full">{t.complete}</span> : <>{t.left} <b>{item.remaining}</b></>}</span>
              </div>
            ))}
          </Fragment>
        ))}
      </div>
      {agreement.notes && <p className="followup-notes">{agreement.notes}</p>}
      {usesInstagram && agreement.instagramSyncedAt && <small className="followup-sync">{t.synced}: <bdi>{new Date(agreement.instagramSyncedAt).toLocaleString(arabic ? "ar-BH-u-nu-latn" : "en-GB", { day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })}</bdi></small>}
    </section>
  );
}

// A plain done mark is stored as one manual delivery for the whole agreement.
type Tracking = AgreementRecurrence | "TICK";
type DraftItem = { key: number; id?: string; title: string; quantity: string; tracking: Tracking; source: AgreementSource; notes: string };
const isTick = (item: AgreementItem) => item.source === "MANUAL" && item.recurrence === "TOTAL" && item.quantity === 1;
const trackings: Tracking[] = ["TICK", "MONTHLY", "TOTAL", "UP_TO"];
const trackingExamples: Record<"AR" | "EN", Record<Tracking, string>> = {
  AR: { TICK: "يُنجز مرة واحدة، مثل توثيق الحساب", MONTHLY: "يتكرر كل شهر، مثل 5 ريلز شهريًا", TOTAL: "عدد واحد للاتفاق كله، مثل يومي تصوير", UP_TO: "فقط عند الطلب، مثل تعديلين مجانيين" },
  EN: { TICK: "Done once, like account verification", MONTHLY: "Repeats every month, like 5 reels a month", TOTAL: "One number for the whole agreement, like 2 shoot days", UP_TO: "Only on request, like 2 free revisions" },
};
let nextKey = 0;
const blankItem = (): DraftItem => ({ key: nextKey++, title: "", quantity: "1", tracking: "TICK", source: "MANUAL", notes: "" });

/** The four ways to track an item, each with an example. Works like a native select from the keyboard. */
function TrackingPicker({ value, arabic, t, onChange }: { value: Tracking; arabic: boolean; t: Copy; onChange: (value: Tracking) => void }) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const names: Record<Tracking, string> = { TICK: t.tickOnly, MONTHLY: t.monthly, TOTAL: t.once, UP_TO: t.upTo };
  useEffect(() => {
    if (!open) return;
    list.current?.scrollIntoView({ block: "nearest" });
    list.current?.querySelector<HTMLElement>("[aria-selected=true]")?.focus({ preventScroll: true });
  }, [open]);
  const close = () => {
    setOpen(false);
    button.current?.focus({ preventScroll: true });
  };
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (step) {
      event.preventDefault();
      if (!open) return setOpen(true);
      const options = [...(list.current?.children ?? [])] as HTMLElement[];
      options[Math.min(options.length - 1, Math.max(0, options.indexOf(document.activeElement as HTMLElement) + step))]?.focus();
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    }
  };
  return (
    <div className="followup-tracking" onKeyDown={onKeyDown} onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
      <button ref={button} type="button" aria-haspopup="listbox" aria-expanded={open} aria-label={`${t.repeat} ${names[value]}`} onClick={() => setOpen(!open)}><span>{names[value]}</span><ChevronDown size={14} /></button>
      {open && (
        <div ref={list} role="listbox" aria-label={t.repeat}>
          {trackings.map((tracking) => (
            <button key={tracking} type="button" role="option" tabIndex={-1} aria-selected={tracking === value} onClick={() => { onChange(tracking); close(); }}>
              <b>{names[tracking]}</b>
              <small>{trackingExamples[arabic ? "AR" : "EN"][tracking]}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** How many months the agreement covers, or null while its dates are missing or not usable yet. */
function monthsBetween(startDate: string, endDate: string) {
  const [start, end] = [new Date(startDate), new Date(endDate)];
  const days = (end.valueOf() - start.valueOf()) / 86_400_000;
  // The server accepts up to 36 months; a half-typed year must not count centuries of them.
  return days >= 0 && days <= 1100 ? agreementPeriods(start, end).length : null;
}

/** Says in one sentence what the row above will count, so a wrong choice is noticed before saving. */
function ItemSummary({ item, months, arabic }: { item: DraftItem; months: number | null; arabic: boolean }) {
  if (item.tracking === "TICK") return <p>{arabic ? <>يضغط الموظف <b>تم</b> عند الإنجاز.</> : <>Staff press <b>Done</b> when it is finished.</>}</p>;
  const quantity = Number(item.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) return null;
  const countedBy = item.source === "MANUAL"
    ? arabic ? "يسجّله الموظف عند الإنجاز." : "Staff log it when done."
    : item.source === "REPORT"
      ? arabic ? "يُحسب تلقائيًا من التقارير المعتمدة." : "Counted automatically from approved reports."
      : arabic ? "يُحسب تلقائيًا من Instagram." : "Counted automatically from Instagram.";
  if (item.tracking === "UP_TO") return <p>{arabic ? <>متاح حتى <b>{quantity}</b> إذا طلب العميل، ولا يُحسب متأخرًا.</> : <>Up to <b>{quantity}</b> if the client asks, never late.</>} {countedBy}</p>;
  if (item.tracking === "MONTHLY" && !months) return <p>{arabic ? <>المتفق عليه <b>{quantity}</b> كل شهر.</> : <><b>{quantity}</b> every month.</>} {countedBy}</p>;
  if (item.tracking === "MONTHLY" && months! > 1) return <p>{arabic ? <>المتفق عليه {quantity} كل شهر × {counted("months", months!, true)} = <b>{quantity * months!}</b>.</> : <>{quantity} every month × {counted("months", months!, false)} = <b>{quantity * months!}</b>.</>} {countedBy}</p>;
  return <p>{arabic ? <>المتفق عليه <b>{quantity}</b> طوال الاتفاق.</> : <><b>{quantity}</b> for the whole agreement.</>} {countedBy}</p>;
}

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
    ? source.items.map((item) => ({ key: nextKey++, ...(agreement ? { id: item.id } : {}), title: item.title, quantity: String(item.quantity), tracking: isTick(item) ? "TICK" as const : item.recurrence, source: item.source, notes: item.notes ?? "" }))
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
  const months = monthsBetween(form.startDate, form.endDate);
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
          <div className="followup-item-fields followup-item-head" aria-hidden="true"><span>{t.item}</span><span>{t.repeat}</span><span>{t.quantity}</span><span>{t.source}</span></div>
          {items.map((item) => (
            <div className="followup-item" key={item.key}>
              <div className="followup-item-fields">
                <input required maxLength={160} aria-label={t.item} placeholder={t.item} value={item.title} onChange={(event) => change(item.key, { title: event.target.value })} />
                <TrackingPicker value={item.tracking} arabic={arabic} t={t} onChange={(tracking) => change(item.key, { tracking })} />
                {item.tracking !== "TICK" && <input required type="number" min={1} max={1000} aria-label={t.quantity} placeholder={t.quantity} value={item.quantity} onChange={(event) => change(item.key, { quantity: event.target.value })} />}
                {item.tracking !== "TICK" && <select aria-label={t.source} value={item.source} onChange={(event) => change(item.key, { source: event.target.value as AgreementSource })}>
                  {(Object.keys(labels) as AgreementSource[]).map((source) => <option key={source} value={source}>{labels[source]}</option>)}
                </select>}
                <button type="button" className="mini danger" aria-label={`${t.remove}: ${item.title}`} disabled={items.length === 1} onClick={() => setItems((current) => current.filter((entry) => entry.key !== item.key))}><Trash2 size={14} /></button>
              </div>
              <input className="followup-item-note" maxLength={MAX_ITEM_NOTES} aria-label={`${t.itemNote}: ${item.title}`} placeholder={t.itemNote} value={item.notes} onChange={(event) => change(item.key, { notes: event.target.value })} />
              <ItemSummary item={item} months={months} arabic={arabic} />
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
