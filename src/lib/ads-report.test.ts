import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  db: { sponsoredAd: { findMany: vi.fn() }, clientAdBudget: { findUnique: vi.fn() }, socialPost: { findMany: vi.fn() } },
  listClientAds: vi.fn(),
  getAdCurrencyRates: vi.fn(),
}));
vi.mock("@/lib/db", () => ({ db: mocks.db }));
vi.mock("@/lib/ads-insights", () => ({ listClientAds: mocks.listClientAds }));
vi.mock("@/lib/ad-currency", () => ({ getAdCurrencyRates: mocks.getAdCurrencyRates }));

import { adJourneyResult, buildAdsReport, objectiveLabel, pickResultSpec } from "@/lib/ads-report";

const base = {
  actions: [] as Array<{ action_type?: string; value?: string }>,
  costPerActionType: [] as Array<{ action_type?: string; value?: string }>,
  spend: 50,
  impressions: 10_000,
};

describe("pickResultSpec", () => {
  it("prefers the adset optimization goal over the campaign objective", () => {
    // A reach campaign optimized for conversations should report messages, not impressions.
    expect(pickResultSpec("OUTCOME_AWARENESS", "CONVERSATIONS").key).toBe("messages");
  });

  it("falls back to the campaign objective when no goal matches", () => {
    expect(pickResultSpec("OUTCOME_TRAFFIC", null).key).toBe("traffic");
    expect(pickResultSpec("LINK_CLICKS", "IMPRESSIONS").key).toBe("awareness");
  });

  it("matches legacy and outcome_* objective names", () => {
    expect(pickResultSpec("LEAD_GENERATION", null).key).toBe("leads");
    expect(pickResultSpec("OUTCOME_SALES", null).key).toBe("sales");
    expect(pickResultSpec("VIDEO_VIEWS", null).key).toBe("video");
    expect(pickResultSpec("POST_ENGAGEMENT", null).key).toBe("engagement");
  });

  it("defaults to awareness for unknown or missing objectives", () => {
    expect(pickResultSpec(null, null).key).toBe("awareness");
    expect(pickResultSpec("SOME_FUTURE_OBJECTIVE", null).key).toBe("awareness");
  });
});

describe("objectiveLabel", () => {
  it("maps Meta objective enums to Arabic labels", () => {
    expect(objectiveLabel("OUTCOME_ENGAGEMENT")).toBe("التفاعل");
    expect(objectiveLabel("OUTCOME_TRAFFIC")).toBe("الزيارات");
  });

  it("has a generic label for unknown objectives", () => {
    expect(objectiveLabel("OUTCOME_WHATEVER_NEXT")).toBe("حملة إعلانية");
    expect(objectiveLabel(null)).toBe("حملة إعلانية");
  });
});

describe("adJourneyResult", () => {
  it("reports messaging conversations and their cost", () => {
    const result = adJourneyResult({
      ...base,
      objective: "OUTCOME_ENGAGEMENT",
      optimizationGoal: "CONVERSATIONS",
      actions: [{ action_type: "onsite_conversion.messaging_conversation_started_7d", value: "40" }],
      costPerActionType: [{ action_type: "onsite_conversion.messaging_conversation_started_7d", value: "1.25" }],
    });
    expect(result.key).toBe("messages");
    expect(result.value).toBe(40);
    expect(result.costPerResult).toBe(1.25);
  });

  it("reports link clicks for traffic campaigns", () => {
    const result = adJourneyResult({
      ...base,
      objective: "OUTCOME_TRAFFIC",
      optimizationGoal: null,
      actions: [{ action_type: "link_click", value: "250" }],
    });
    expect(result.key).toBe("traffic");
    expect(result.value).toBe(250);
    expect(result.costPerResult).toBeCloseTo(0.2); // spend ÷ results when Meta gives no cost
  });

  it("sums organic-style interaction buckets when post_engagement is absent", () => {
    const result = adJourneyResult({
      ...base,
      objective: "POST_ENGAGEMENT",
      optimizationGoal: null,
      actions: [
        { action_type: "like", value: "10" },
        { action_type: "post_comment", value: "3" },
        { action_type: "post_save", value: "5" },
        { action_type: "share", value: "2" },
      ],
    });
    expect(result.key).toBe("engagement");
    expect(result.value).toBe(20);
  });

  it("uses impressions + CPM for awareness campaigns", () => {
    const result = adJourneyResult({ ...base, objective: "OUTCOME_AWARENESS", optimizationGoal: "REACH" });
    expect(result.key).toBe("awareness");
    expect(result.value).toBe(10_000);
    expect(result.costPerResult).toBeCloseTo(5); // 50 spend / 10,000 impressions × 1000
  });

  it("returns a null result value (not zero) when the action is missing", () => {
    const result = adJourneyResult({ ...base, objective: "OUTCOME_LEADS", optimizationGoal: null });
    expect(result.key).toBe("leads");
    expect(result.value).toBeNull();
    expect(result.costPerResult).toBeNull();
  });
});

describe("buildAdsReport", () => {
  const manual = {
    id: "s1", clientId: "c1", socialPostId: null, title: "Contest", postUrl: null, actualSpend: 25, currency: "BHD",
    startDate: new Date("2026-12-10"), endDate: new Date("2026-12-17"), budgetYear: 2026, budgetMonth: 12,
    metaAdAccountId: null, metaAdId: "m1", paidReach: null, impressions: null, clicks: null, ctr: null, cpc: null, cpm: null,
    createdAt: new Date("2026-12-10"), updatedAt: new Date("2026-12-10"), socialPost: null,
  };
  const metaAd = (metaAdId: string) => ({ metaAdId, name: metaAdId, instagramMediaId: null, previewUrl: null, campaignId: "k", campaignName: "K", campaignObjective: null, optimizationGoal: null, effectiveStatus: "ACTIVE", spend: 100, reach: 1, impressions: 1, clicks: 1, actions: [], costPerActionType: [] });

  beforeEach(() => {
    mocks.db.sponsoredAd.findMany.mockResolvedValue([manual]);
    mocks.db.clientAdBudget.findUnique.mockResolvedValue({ plannedBudget: 200, currency: "BHD" });
    mocks.getAdCurrencyRates.mockResolvedValue({ rates: { BHD: 1, USD: 0.376 }, updatedAt: null });
  });

  it("lists each ad once and returns the stored entry behind every manual card", async () => {
    mocks.listClientAds.mockResolvedValue({ ads: [metaAd("m1"), metaAd("m2")], currency: "USD" });
    const report = await buildAdsReport("c1", 2026, 12);
    const cards = report.campaigns.flatMap((campaign) => campaign.ads);
    expect(cards.map((ad) => ad.metaAdId).sort()).toEqual(["m1", "m2"]);
    expect(report.manualAds.map((ad) => ad.id)).toEqual(cards.flatMap((ad) => ad.sponsoredAdId ?? []));
    expect(report.summary?.totalActualSpend).toBeCloseTo(25 + 37.6);
    expect(report.summary?.adsCount).toBe(2);
    // The client's PDF prints these names, so they must not say an ad was entered by hand.
    expect(report.campaigns.map((campaign) => campaign.name)).toEqual(["K", "إعلانات أخرى"]);
    expect(JSON.stringify(report.campaigns)).not.toContain("يدوي");
  });

  it("keeps manual ads but gives no budget total when the Meta fetch failed", async () => {
    mocks.listClientAds.mockRejectedValue(new Error("META_DOWN"));
    const report = await buildAdsReport("c1", 2026, 12);
    expect(report.status).toBe("ERROR");
    expect(report.manualAds).toHaveLength(1);
    expect(report.summary).toBeNull();
    expect(report.totals.spendBhd).toBeNull();
  });
});
