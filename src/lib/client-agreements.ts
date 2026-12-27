/** Business logic for "متابعة العملاء": what a client agreed to, and how much of it is delivered.
 * Instagram and report items are counted from data the dashboard already has, so employees only touch
 * the few items nothing else records. Prices are never accepted or stored. */

export const agreementSources = ["INSTAGRAM_POST", "INSTAGRAM_STILL", "INSTAGRAM_IMAGE", "INSTAGRAM_CAROUSEL", "INSTAGRAM_VIDEO", "REPORT", "MANUAL"] as const;
export type AgreementSource = (typeof agreementSources)[number];
export const agreementRecurrences = ["MONTHLY", "TOTAL", "UP_TO"] as const;
export type AgreementRecurrence = (typeof agreementRecurrences)[number];

/** periodIndex used for the progress of an item agreed once for the whole agreement. */
export const WHOLE_AGREEMENT = -1;

const DAY_MS = 86_400_000;
const MAX_ITEMS = 30;
const MAX_QUANTITY = 1000;
const MAX_MONTHS = 36;

export type AgreementPeriod = { index: number; start: Date; end: Date };

function utcDay(date: Date) {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
}

function addMonths(date: Date, months: number) {
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, Math.min(date.getUTCDate(), lastDay)));
}

/** Months counted from the agreement's own start day (15 Nov – 14 Dec, ...), so a three-month
 * agreement always has three periods. Dates are UTC days, like report periods; `end` is inclusive. */
export function agreementPeriods(startDate: Date, endDate: Date): AgreementPeriod[] {
  const periods: AgreementPeriod[] = [];
  for (let index = 0; ; index++) {
    const start = addMonths(startDate, index);
    if (start > endDate) return periods;
    const end = new Date(addMonths(startDate, index + 1).valueOf() - DAY_MS);
    periods.push({ index, start, end: end < endDate ? end : endDate });
  }
}

/** The same length of agreement starting the day after this one ends, for renewing an invoice. */
export function renewalDates(startDate: Date, endDate: Date) {
  const start = new Date(endDate.valueOf() + DAY_MS);
  const months = agreementPeriods(startDate, endDate).length;
  const wholeMonths = addMonths(startDate, months).valueOf() === start.valueOf();
  const end = wholeMonths ? new Date(addMonths(start, months).valueOf() - DAY_MS) : new Date(start.valueOf() + endDate.valueOf() - startDate.valueOf());
  return { start, end };
}

export type AgreementItemInput = { id?: string; title: string; quantity: number; recurrence: AgreementRecurrence; source: AgreementSource; /** Left out when the caller did not send it, so an existing note is kept. */ notes?: string | null };
export type AgreementInput = { clientId: string; title: string; invoiceNumber: string | null; startDate: Date; endDate: Date; notes: string | null; items: AgreementItemInput[] };
export type AgreementParseResult = { ok: true; data: AgreementInput } | { ok: false; error: string };

function text(value: unknown, maxLength: number) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function day(value: unknown) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00.000Z`);
  return Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== value ? null : date;
}

const currency = "(?:BHD|BD|USD|SAR|AED|KWD|QAR|OMR|\\$|د\\.\\s?ب|دينار|دنانير|ريال|درهم|دولار|فلس)";
const amountPattern = new RegExp(`[\\d٠-٩]\\s*${currency}|${currency}\\.?\\s*[\\d٠-٩]`, "i");

const amountError = "تُحفظ الاتفاقات بدون مبالغ. احذفي المبلغ واتركي وصف العمل.";
export const MAX_ITEM_NOTES = 500;

export function parseItemNotes(value: string): { ok: true; notes: string | null } | { ok: false; error: string } {
  const notes = text(value, MAX_ITEM_NOTES);
  return amountPattern.test(notes) ? { ok: false, error: amountError } : { ok: true, notes: notes || null };
}

export function parseAgreementInput(body: unknown): AgreementParseResult {
  const fail = (error: string): AgreementParseResult => ({ ok: false, error });
  if (!body || typeof body !== "object") return fail("بيانات الاتفاق غير صحيحة.");
  const raw = body as Record<string, unknown>;
  const clientId = text(raw.clientId, 100);
  if (!clientId) return fail("اختاري العميل.");
  const title = text(raw.title, 160);
  if (!title) return fail("اكتبي اسم الاتفاق.");
  const startDate = day(raw.startDate);
  const endDate = day(raw.endDate);
  if (!startDate || !endDate) return fail("حددي بداية ونهاية الاتفاق.");
  if (endDate < startDate) return fail("نهاية الاتفاق لازم تكون بعد بدايته.");
  if (endDate >= addMonths(startDate, MAX_MONTHS)) return fail(`مدة الاتفاق لا تتجاوز ${MAX_MONTHS} شهراً.`);
  if (!Array.isArray(raw.items) || raw.items.length === 0) return fail("أضيفي بنداً واحداً على الأقل.");
  if (raw.items.length > MAX_ITEMS) return fail(`الحد الأقصى ${MAX_ITEMS} بنداً.`);
  const items: AgreementItemInput[] = [];
  for (const entry of raw.items as unknown[]) {
    const item = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
    const itemTitle = text(item.title, 160);
    if (!itemTitle) return fail("اكتبي اسم كل بند.");
    const quantity = Number(item.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) return fail(`عدد "${itemTitle}" غير صحيح.`);
    if (!agreementRecurrences.includes(item.recurrence as AgreementRecurrence) || !agreementSources.includes(item.source as AgreementSource)) return fail(`إعدادات "${itemTitle}" غير صحيحة.`);
    items.push({ ...(typeof item.id === "string" && item.id ? { id: item.id } : {}), title: itemTitle, quantity, recurrence: item.recurrence as AgreementRecurrence, source: item.source as AgreementSource, ...(typeof item.notes === "string" ? { notes: text(item.notes, MAX_ITEM_NOTES) || null } : {}) });
  }
  if ([title, text(raw.notes, 2000), ...items.flatMap((item) => [item.title, item.notes ?? ""])].some((value) => amountPattern.test(value))) return fail(amountError);
  return { ok: true, data: { clientId, title, invoiceNumber: text(raw.invoiceNumber, 60) || null, startDate, endDate, notes: text(raw.notes, 2000) || null, items } };
}

export type AgreementRecord = {
  createdAt?: Date;
  startDate: Date;
  endDate: Date;
  items: Array<{ id: string; title: string; quantity: number; recurrence: AgreementRecurrence; source: AgreementSource; notes?: string | null; progress: Array<{ periodIndex: number; done: number; updatedAt?: Date; updatedBy?: string | null }> }>;
};
export type DeliveredWork = {
  /** The client's own Instagram posts, with Meta's raw media_type. */
  posts: Array<{ mediaType: string; publishedAt: Date }>;
  /** periodStart of every approved or exported report. */
  reports: Date[];
};

const mediaTypes: Partial<Record<AgreementSource, string[]>> = {
  INSTAGRAM_POST: ["IMAGE", "CAROUSEL_ALBUM", "VIDEO", "REELS"],
  INSTAGRAM_STILL: ["IMAGE", "CAROUSEL_ALBUM"],
  INSTAGRAM_IMAGE: ["IMAGE"],
  INSTAGRAM_CAROUSEL: ["CAROUSEL_ALBUM"],
  INSTAGRAM_VIDEO: ["VIDEO", "REELS"],
};

/** Days without an update before a manual item asks to be confirmed; shorter once the end is close. */
const CONFIRM_AFTER_DAYS = 7;
const CONFIRM_AFTER_DAYS_NEAR_END = 2;
const NEAR_END_DAYS = 7;

function countBetween(dates: Date[], start: Date, end: Date) {
  const until = end.valueOf() + DAY_MS;
  return dates.filter((date) => date >= start && date.valueOf() < until).length;
}

export function agreementProgress(agreement: AgreementRecord, work: DeliveredWork, now = new Date()) {
  const today = utcDay(now);
  const periods = agreementPeriods(agreement.startDate, agreement.endDate);
  const finishedPeriods = periods.filter((period) => period.end < today).length;
  const ended = agreement.endDate < today;
  const nearEnd = agreement.endDate.valueOf() - today.valueOf() < NEAR_END_DAYS * DAY_MS;
  const started = periods.filter((period) => period.start <= today);
  const items = agreement.items.map((item) => {
    const monthly = item.recurrence === "MONTHLY";
    const types = mediaTypes[item.source];
    const dates = item.source === "REPORT" ? work.reports : work.posts.filter((post) => types?.includes(post.mediaType)).map((post) => post.publishedAt);
    const manual = (index: number) => item.progress.find((entry) => entry.periodIndex === index)?.done ?? 0;
    const byPeriod = monthly
      ? periods.map((period) => (item.source === "MANUAL" ? manual(period.index) : countBetween(dates, period.start, period.end)))
      : null;
    const done = byPeriod
      ? byPeriod.reduce((sum, value) => sum + value, 0)
      : item.source === "MANUAL" ? manual(WHOLE_AGREEMENT) : countBetween(dates, agreement.startDate, agreement.endDate);
    const upTo = item.recurrence === "UP_TO";
    const agreed = monthly ? item.quantity * periods.length : item.quantity;
    // What should already be delivered: every finished month, or all of it once the agreement ends.
    const due = monthly ? item.quantity * finishedPeriods : ended && !upTo ? item.quantity : 0;
    const updates = item.source === "MANUAL" ? item.progress.filter((entry) => entry.updatedAt) : [];
    const last = updates.reduce<(typeof updates)[number] | null>((latest, entry) => (!latest || entry.updatedAt! > latest.updatedAt! ? entry : latest), null);
    // The first count staff still owe: the earliest started month that is short, or the whole agreement.
    // Up-to items are never owed, and automatic items cannot be forgotten.
    const open = item.source !== "MANUAL" || upTo || !started.length
      ? null
      : byPeriod
        ? started.map((period) => ({ periodIndex: period.index, value: byPeriod[period.index], target: item.quantity })).find((entry) => entry.value < entry.target) ?? null
        : done < item.quantity ? { periodIndex: WHOLE_AGREEMENT, value: done, target: item.quantity } : null;
    const quietSince = last?.updatedAt ?? new Date(Math.max(agreement.startDate.valueOf(), agreement.createdAt?.valueOf() ?? 0));
    const quietDays = (now.valueOf() - quietSince.valueOf()) / DAY_MS;
    const forgotten = nearEnd ? !last || quietDays >= CONFIRM_AFTER_DAYS_NEAR_END : quietDays >= CONFIRM_AFTER_DAYS;
    return { confirm: open && forgotten ? { ...open, nearEnd } : null, updatedAt: last?.updatedAt?.toISOString() ?? null, updatedBy: last?.updatedBy ?? null, id: item.id, title: item.title, notes: item.notes ?? null, quantity: item.quantity, recurrence: item.recurrence, source: item.source, byPeriod, done, agreed, remaining: Math.max(0, agreed - done), late: Math.max(0, due - done) };
  });
  const owed = items.filter((item) => item.recurrence !== "UP_TO");
  const agreed = owed.reduce((sum, item) => sum + item.agreed, 0);
  const remaining = owed.reduce((sum, item) => sum + item.remaining, 0);
  return {
    status: ended ? "ENDED" as const : agreement.startDate > today ? "UPCOMING" as const : "ACTIVE" as const,
    // Inclusive of today: an agreement ending today has one day left.
    daysLeft: ended ? 0 : Math.round((agreement.endDate.valueOf() - Math.max(today.valueOf(), agreement.startDate.valueOf())) / DAY_MS) + 1,
    periods: periods.map((period) => ({ index: period.index, start: period.start.toISOString().slice(0, 10), end: period.end.toISOString().slice(0, 10), started: period.start <= today })),
    items,
    agreed,
    // Extra work on one item never hides a shortage on another.
    done: agreed - remaining,
    remaining,
    late: items.reduce((sum, item) => sum + item.late, 0),
  };
}
