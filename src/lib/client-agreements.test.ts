import { describe, expect, it } from "vitest";
import { agreementPeriods, agreementProgress, parseAgreementInput, parseItemNotes, renewalDates, WHOLE_AGREEMENT, type AgreementRecord } from "./client-agreements";

const d = (value: string) => new Date(`${value}T00:00:00.000Z`);
const post = (mediaType: string, at: string) => ({ mediaType, publishedAt: new Date(at) });
const item = (over: Partial<AgreementRecord["items"][number]>) => ({ id: "i", title: "بند", quantity: 2, recurrence: "MONTHLY" as const, source: "INSTAGRAM_VIDEO" as const, progress: [], ...over });
const agreement = (items: AgreementRecord["items"]): AgreementRecord => ({ startDate: d("2026-11-01"), endDate: d("2027-01-31"), items });
const now = new Date("2026-12-24T12:00:00Z");

describe("agreementPeriods", () => {
  it("splits calendar and mid-month agreements into their agreed number of months", () => {
    expect(agreementPeriods(d("2026-11-01"), d("2027-01-31"))).toHaveLength(3);
    const mid = agreementPeriods(d("2026-11-15"), d("2027-02-14"));
    expect(mid.map((p) => [p.start, p.end].map((x) => x.toISOString().slice(0, 10)))).toEqual([["2026-11-15", "2026-12-14"], ["2026-12-15", "2027-01-14"], ["2027-01-15", "2027-02-14"]]);
  });
  it("handles a start on the 31st without gaps or overlaps", () => {
    const periods = agreementPeriods(d("2027-01-31"), d("2027-04-29"));
    periods.slice(1).forEach((p, i) => expect(p.start.valueOf() - periods[i].end.valueOf()).toBe(86_400_000));
    expect(periods).toHaveLength(3);
  });
});

describe("agreementProgress", () => {
  it("counts each Instagram type by month and includes the whole last day", () => {
    const posts = [post("VIDEO", "2026-10-31T23:59:59Z"), post("VIDEO", "2026-11-01T00:00:00Z"), post("VIDEO", "2026-11-30T23:59:59Z"), post("VIDEO", "2026-12-05T10:00:00Z"), post("IMAGE", "2026-12-05T10:00:00Z"), post("VIDEO", "2027-01-31T20:00:00Z")];
    const result = agreementProgress(agreement([item({})]), { posts, reports: [] }, now);
    expect(result.items[0]).toMatchObject({ byPeriod: [2, 1, 1], done: 4, agreed: 6, remaining: 2, late: 0 });
    expect(result.status).toBe("ACTIVE");
    expect(result.daysLeft).toBe(39);
  });
  it("counts every feed type for an all-posts item", () => {
    const posts = ["IMAGE", "CAROUSEL_ALBUM", "VIDEO"].map((type) => post(type, "2026-11-10T00:00:00Z"));
    expect(agreementProgress(agreement([item({ source: "INSTAGRAM_POST" })]), { posts, reports: [] }, now).items[0].byPeriod).toEqual([3, 0, 0]);
  });
  it("is late only for finished months", () => {
    const result = agreementProgress(agreement([item({})]), { posts: [post("VIDEO", "2026-11-03T00:00:00Z")], reports: [] }, now);
    expect(result.items[0].late).toBe(1);
  });
  it("reads manual and report items from their own data", () => {
    const result = agreementProgress(agreement([
      item({ id: "a", source: "MANUAL", recurrence: "TOTAL", progress: [{ periodIndex: WHOLE_AGREEMENT, done: 1 }] }),
      item({ id: "b", source: "REPORT", quantity: 1 }),
    ]), { posts: [], reports: [d("2026-11-01")] }, now);
    expect(result.items[0]).toMatchObject({ byPeriod: null, done: 1, agreed: 2, remaining: 1, late: 0 });
    expect(result.items[1]).toMatchObject({ byPeriod: [1, 0, 0], remaining: 2, late: 0 });
  });
  it("never lets extra work on one item hide a shortage on another", () => {
    const posts = Array.from({ length: 10 }, () => post("IMAGE", "2026-11-10T00:00:00Z"));
    const result = agreementProgress(agreement([item({ id: "a", source: "INSTAGRAM_IMAGE" }), item({ id: "b" })]), { posts, reports: [] }, now);
    expect(result).toMatchObject({ agreed: 12, done: 6, remaining: 6 });
  });
  it("ends the day after the last day", () => {
    expect(agreementProgress(agreement([item({})]), { posts: [], reports: [] }, new Date("2027-01-31T23:00:00Z"))).toMatchObject({ status: "ACTIVE", daysLeft: 1 });
    expect(agreementProgress(agreement([item({})]), { posts: [], reports: [] }, d("2027-02-01"))).toMatchObject({ status: "ENDED", daysLeft: 0, late: 6 });
  });
});

describe("different invoice shapes", () => {
  it("counts photo and graphic posts together without reels", () => {
    const posts = ["IMAGE", "CAROUSEL_ALBUM", "VIDEO"].map((type) => post(type, "2026-11-10T00:00:00Z"));
    expect(agreementProgress(agreement([item({ source: "INSTAGRAM_STILL" })]), { posts, reports: [] }, now).items[0].byPeriod).toEqual([2, 0, 0]);
  });
  it("tracks an up-to item without owing it, even after the end", () => {
    const result = agreementProgress(agreement([item({ id: "a", source: "MANUAL", recurrence: "UP_TO", progress: [{ periodIndex: WHOLE_AGREEMENT, done: 1 }] }), item({ id: "b", source: "MANUAL", recurrence: "TOTAL", quantity: 1 })]), { posts: [], reports: [] }, d("2027-03-01"));
    expect(result.items[0]).toMatchObject({ done: 1, agreed: 2, remaining: 1, late: 0 });
    expect(result).toMatchObject({ agreed: 1, done: 0, remaining: 1, late: 1 });
  });
  it("renews whole months by calendar and short jobs by days", () => {
    const dates = (start: string, end: string) => Object.values(renewalDates(d(start), d(end))).map((date) => date.toISOString().slice(0, 10));
    expect(dates("2026-12-01", "2026-12-31")).toEqual(["2027-01-01", "2027-01-31"]);
    expect(dates("2026-11-01", "2027-01-31")).toEqual(["2027-02-01", "2027-04-30"]);
    expect(dates("2026-10-18", "2026-10-19")).toEqual(["2026-10-20", "2026-10-21"]);
  });
});

describe("items waiting for confirmation", () => {
  const confirm = (over: Partial<AgreementRecord["items"][number]>, at: Date, createdAt = d("2026-11-01")) => agreementProgress({ ...agreement([item({ source: "MANUAL", recurrence: "TOTAL", ...over })]), createdAt }, { posts: [], reports: [] }, at).items[0].confirm;
  const updated = (updatedAt: string, done = 1, periodIndex = WHOLE_AGREEMENT) => ({ progress: [{ periodIndex, done, updatedAt: new Date(updatedAt), updatedBy: "م" }] });
  it("asks after a quiet week and stops once someone confirms", () => {
    expect(confirm(updated("2026-12-18T00:00:00Z"), now)).toBeNull();
    expect(confirm(updated("2026-12-16T00:00:00Z"), now)).toEqual({ periodIndex: -1, value: 1, target: 2, nearEnd: false });
  });
  it("does not ask right after an old agreement is entered", () => {
    expect(confirm({}, now, new Date("2026-12-23T00:00:00Z"))).toBeNull();
    expect(confirm({}, now)).not.toBeNull();
  });
  it("asks sooner near and after the end", () => {
    const late = new Date("2027-01-28T00:00:00Z");
    expect(confirm({}, late, late)).toMatchObject({ nearEnd: true });
    expect(confirm(updated("2027-01-27T00:00:00Z"), late)).toBeNull();
    expect(confirm(updated("2027-01-25T00:00:00Z"), late)).not.toBeNull();
    expect(confirm(updated("2027-01-25T00:00:00Z"), d("2027-03-01"))).not.toBeNull();
  });
  it("points a monthly item at its first short month and ignores future ones", () => {
    expect(confirm({ recurrence: "MONTHLY", ...updated("2026-11-20T00:00:00Z", 2, 0) }, now)).toMatchObject({ periodIndex: 1, value: 0 });
    expect(confirm({ recurrence: "MONTHLY", ...updated("2026-11-10T00:00:00Z", 2, 0) }, new Date("2026-11-29T00:00:00Z"))).toBeNull();
  });
  it("skips finished, up-to, automatic and not-started items", () => {
    expect(confirm(updated("2026-11-02T00:00:00Z", 2), now)).toBeNull();
    expect(confirm({ recurrence: "UP_TO" }, now)).toBeNull();
    expect(confirm({ source: "REPORT" }, now)).toBeNull();
    expect(confirm({}, d("2026-10-01"), d("2026-09-01"))).toBeNull();
  });
});

describe("parseAgreementInput", () => {
  const valid = { clientId: "c", title: "إدارة", startDate: "2026-11-01", endDate: "2027-01-31", items: [{ title: "ريلز", quantity: 4, recurrence: "MONTHLY", source: "INSTAGRAM_VIDEO", rate: 900 }], total: 900 };
  it("drops any price sent with the agreement", () => {
    const result = parseAgreementInput(valid);
    expect(result.ok).toBe(true);
    expect(JSON.stringify(result)).not.toContain("900");
  });
  it.each([[{ clientId: "" }], [{ endDate: "2026-10-01" }], [{ startDate: "2026-02-31" }], [{ items: [] }], [{ endDate: "2099-01-01" }], [{ items: [{ ...valid.items[0], quantity: 0 }] }], [{ items: [{ ...valid.items[0], source: "ZOHO" }] }]])("rejects %j", (change) => {
    expect(parseAgreementInput({ ...valid, ...change }).ok).toBe(false);
  });
  it("keeps item notes, tells a cleared note from one that was not sent, and refuses amounts in them", () => {
    const withNotes = (notes?: unknown) => parseAgreementInput({ ...valid, items: [{ ...valid.items[0], notes }] });
    const saved = (notes?: unknown) => { const result = withNotes(notes); return result.ok ? result.data.items[0] : null; };
    expect(saved(" مقاس ستوري ")).toMatchObject({ notes: "مقاس ستوري" });
    expect(saved("")).toMatchObject({ notes: null });
    expect(saved()).not.toHaveProperty("notes");
    expect(withNotes("50 BHD").ok).toBe(false);
    expect(parseItemNotes("50 BHD").ok).toBe(false);
    expect(parseItemNotes("  ")).toEqual({ ok: true, notes: null });
  });
  it("refuses amounts of money but keeps ordinary numbers", () => {
    const withTitle = (title: string) => parseAgreementInput({ ...valid, items: [{ ...valid.items[0], title }] }).ok;
    ["إعلان ممول 50 دينار", "إعلان BHD 50.000", "ريلز ٣٠ د.ب", "Ads $100", "Shoot 20 BD"].forEach((title) => expect(withTitle(title)).toBe(false));
    ["تصوير 8 ساعات", "4 reels", "فيديو 60 ثانية", "حملة دينار الخير", "BDF event 2026"].forEach((title) => expect(withTitle(title)).toBe(true));
    expect(parseAgreementInput({ ...valid, notes: "الإجمالي 900 BHD" }).ok).toBe(false);
  });
});
