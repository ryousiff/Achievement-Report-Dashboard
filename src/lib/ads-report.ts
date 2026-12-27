/** Ads report builder: turns the client's scoped Meta ads (plus manual sponsored-ad entries)
 * into per-ad "journey" rows — creative → campaign objective → optimization goal → delivery →
 * the result metric that matches the objective → cost per result — grouped by campaign for the
 * dedicated الإعلانات page and its slide-based PDF export. */

import { db } from "@/lib/db";
import { listClientAds, type ScopedAdInsight } from "@/lib/ads-insights";
import { serializeSponsoredAd, sponsoredAdPostSelect } from "@/lib/sponsored-ads-serializer";
import { mediaThumbnailUrl } from "@/lib/media-storage";
import { combinedSponsoredAdSummary } from "@/lib/sponsored-ads";
import { getAdCurrencyRates } from "@/lib/ad-currency";

export type AdActionValue = { action_type?: string; value?: string };

export type AdJourneyResult = {
  /** Stable key (e.g. "messages", "traffic") so callers can aggregate matching results. */
  key: string;
  /** Arabic name of the result metric, e.g. "محادثات بدأت". */
  label: string;
  value: number | null;
  /** Arabic name of the cost metric, e.g. "تكلفة المحادثة". */
  costLabel: string;
  /** Spend ÷ result in the ad account's own currency (CPM ×1000 for awareness). */
  costPerResult: number | null;
};

type ResultSpec = {
  key: string;
  label: string;
  costLabel: string;
  /** Keywords matched (uppercase) against campaign objective / adset optimization_goal. */
  objectives: string[];
  goals: string[];
  /** Action types tried in order inside `actions`/`cost_per_action_type`. */
  actionTypes: string[];
};

/** Ordered by specificity — the first spec whose goal/objective keyword matches wins. */
const RESULT_SPECS: ResultSpec[] = [
  {
    key: "messages",
    label: "محادثات بدأت",
    costLabel: "تكلفة المحادثة",
    objectives: ["MESSAGE"],
    goals: ["CONVERSATION", "MESSAGE"],
    actionTypes: ["onsite_conversion.messaging_conversation_started_7d", "messaging_conversation_started_7d"],
  },
  {
    key: "leads",
    label: "عملاء محتملون",
    costLabel: "تكلفة العميل المحتمل",
    objectives: ["LEAD"],
    goals: ["LEAD"],
    actionTypes: ["lead", "onsite_conversion.lead_grouped", "offsite_conversion.fb_pixel_lead"],
  },
  {
    key: "sales",
    label: "عمليات شراء",
    costLabel: "تكلفة الشراء",
    objectives: ["SALES", "CONVERSION", "PURCHASE"],
    goals: ["OFFSITE_CONVERSION", "PURCHASE", "VALUE", "CONVERSION"],
    actionTypes: ["purchase", "omni_purchase", "offsite_conversion.fb_pixel_purchase"],
  },
  {
    key: "traffic",
    label: "نقرات على الرابط",
    costLabel: "تكلفة النقرة",
    objectives: ["TRAFFIC", "LINK_CLICK"],
    goals: ["LINK_CLICK", "LANDING_PAGE"],
    actionTypes: ["link_click", "landing_page_view"],
  },
  {
    key: "video",
    label: "مشاهدات فيديو",
    costLabel: "تكلفة المشاهدة",
    objectives: ["VIDEO_VIEW"],
    goals: ["VIDEO_VIEW", "THRUPLAY"],
    actionTypes: ["video_view", "thruplay"],
  },
  {
    key: "engagement",
    label: "تفاعلات",
    costLabel: "تكلفة التفاعل",
    objectives: ["ENGAGEMENT"],
    goals: ["POST_ENGAGEMENT", "ENGAGEMENT"],
    actionTypes: ["post_engagement"],
  },
];

const AWARENESS_SPEC: ResultSpec = {
  key: "awareness",
  label: "مرات الظهور",
  costLabel: "التكلفة لكل 1000 ظهور",
  objectives: ["AWARENESS", "REACH", "IMPRESSIONS", "AD_RECALL"],
  goals: ["REACH", "IMPRESSIONS", "AD_RECALL"],
  actionTypes: [],
};

const ENGAGEMENT_FALLBACK_ACTIONS = [
  "like",
  "post_reaction",
  "comment",
  "post_comment",
  "onsite_conversion.post_save",
  "post_save",
  "share",
];

function contains(value: string | null | undefined, keywords: string[]) {
  if (!value) return false;
  const upper = value.toUpperCase();
  return keywords.some((keyword) => upper.includes(keyword));
}

/** Picks the result spec for an ad: adset optimization_goal first (more specific than the
 * campaign objective), then the objective, then the awareness/impressions fallback. */
export function pickResultSpec(objective: string | null | undefined, optimizationGoal: string | null | undefined): ResultSpec {
  for (const spec of [...RESULT_SPECS, AWARENESS_SPEC]) if (contains(optimizationGoal, spec.goals)) return spec;
  for (const spec of [...RESULT_SPECS, AWARENESS_SPEC]) if (contains(objective, spec.objectives)) return spec;
  return AWARENESS_SPEC;
}

/** Arabic label for a raw Meta objective enum (OUTCOME_* or legacy) — shown as the campaign chip. */
export function objectiveLabel(objective: string | null | undefined): string {
  const labels: Record<string, string> = {
    OUTCOME_AWARENESS: "الوعي",
    BRAND_AWARENESS: "الوعي",
    REACH: "الوصول",
    OUTCOME_ENGAGEMENT: "التفاعل",
    POST_ENGAGEMENT: "التفاعل",
    OUTCOME_TRAFFIC: "الزيارات",
    LINK_CLICKS: "الزيارات",
    OUTCOME_LEADS: "العملاء المحتملون",
    LEAD_GENERATION: "العملاء المحتملون",
    OUTCOME_SALES: "المبيعات",
    CONVERSIONS: "المبيعات",
    OUTCOME_APP_PROMOTION: "ترويج التطبيق",
    VIDEO_VIEWS: "مشاهدات الفيديو",
    MESSAGES: "الرسائل",
  };
  return (objective && labels[objective.toUpperCase()]) ?? "حملة إعلانية";
}

function actionValue(actions: AdActionValue[] | null | undefined, actionType: string) {
  const raw = actions?.find((action) => action.action_type === actionType)?.value;
  const value = raw !== undefined ? Number(raw) : NaN;
  return Number.isFinite(value) ? value : null;
}

/** Computes the ad's objective-matched result number and its cost per result. */
export function adJourneyResult(ad: {
  objective: string | null;
  optimizationGoal: string | null;
  actions: AdActionValue[] | null | undefined;
  costPerActionType: AdActionValue[] | null | undefined;
  spend: number;
  impressions: number;
}): AdJourneyResult {
  const spec = pickResultSpec(ad.objective, ad.optimizationGoal);
  let value: number | null;
  if (spec.key === "awareness") {
    value = ad.impressions;
  } else if (spec.key === "engagement") {
    value = actionValue(ad.actions, "post_engagement");
    if (value === null) {
      const parts = ENGAGEMENT_FALLBACK_ACTIONS.map((type) => actionValue(ad.actions, type)).filter((v): v is number => v !== null);
      value = parts.length > 0 ? parts.reduce((a, b) => a + b, 0) : null;
    }
  } else {
    value = spec.actionTypes.map((type) => actionValue(ad.actions, type)).find((v): v is number => v !== null) ?? null;
  }
  let costPerResult: number | null = null;
  if (spec.key === "awareness") {
    costPerResult = value && value > 0 ? (ad.spend / value) * 1000 : null;
  } else {
    costPerResult = spec.actionTypes.map((type) => actionValue(ad.costPerActionType, type)).find((v): v is number => v !== null) ?? null;
    if (costPerResult === null && value && value > 0) costPerResult = ad.spend / value;
  }
  return { key: spec.key, label: spec.label, value, costLabel: spec.costLabel, costPerResult };
}

export type AdJourneyAd = {
  metaAdId: string | null;
  sponsoredAdId: string | null;
  name: string;
  source: "meta" | "manual";
  thumbnailUrl: string | null;
  permalink: string | null;
  campaignId: string | null;
  campaignName: string | null;
  objective: string | null;
  objectiveLabel: string;
  optimizationGoal: string | null;
  effectiveStatus: string | null;
  spend: number;
  currency: string | null;
  reach: number;
  impressions: number;
  clicks: number;
  result: AdJourneyResult;
};

export type AdJourneyCampaign = {
  key: string;
  name: string;
  objectiveLabel: string;
  ads: AdJourneyAd[];
};

export type AdsReportData = {
  year: number;
  month: number;
  status: "READY" | "UNAVAILABLE" | "ERROR";
  currency: string | null;
  campaigns: AdJourneyCampaign[];
  /** The stored entries behind the manual cards, so the page can edit and delete them. */
  manualAds: Array<ReturnType<typeof serializeSponsoredAd>>;
  totals: { adsCount: number; spendBhd: number | null; reach: number; impressions: number; clicks: number };
  budget: { plannedBudget: number; currency: string } | null;
  summary: ReturnType<typeof combinedSponsoredAdSummary>;
  bhdRates: Record<string, number>;
  fxUpdatedAt: string | null;
};

function cleanAdName(name: string | null | undefined) {
  return name?.replace(/^Instagram post:\s*/, "").slice(0, 80) || "إعلان بدون اسم";
}

/** Builds the ads-report payload for one budget month. Manual entries linked to a Meta ad hide
 * the automatic twin (same precedence rule as the sponsored-ads list). Meta failures degrade to
 * status "ERROR" with manual data still included. */
export async function buildAdsReport(clientId: string, year: number, month: number): Promise<AdsReportData> {
  const since = new Date(Date.UTC(year, month - 1, 1));
  const until = new Date(Date.UTC(year, month, 0));

  const manualAds = await db.sponsoredAd.findMany({
    where: { clientId, budgetYear: year, budgetMonth: month },
    orderBy: { startDate: "desc" },
    include: { socialPost: { select: sponsoredAdPostSelect } },
  });
  const storedBudget = await db.clientAdBudget.findUnique({ where: { clientId_year_month: { clientId, year, month } } });
  const budget = storedBudget ? { plannedBudget: Number(storedBudget.plannedBudget), currency: storedBudget.currency } : null;

  let status: AdsReportData["status"] = "UNAVAILABLE";
  let autoAds: ScopedAdInsight[] = [];
  let currency: string | null = null;
  try {
    const listed = await listClientAds(clientId, since, until);
    if (listed) {
      const manualMetaIds = new Set(manualAds.map((ad) => ad.metaAdId).filter((id): id is string => Boolean(id)));
      autoAds = listed.ads.filter((ad) => !manualMetaIds.has(ad.metaAdId));
      currency = listed.currency;
      status = "READY";
    }
  } catch {
    status = "ERROR";
  }

  // Real published-post permalinks + stored thumbnails (same resolution as the sponsored-ads list).
  const mediaIds = autoAds.map((ad) => ad.instagramMediaId).filter((id): id is string => Boolean(id));
  const posts = mediaIds.length > 0
    ? await db.socialPost.findMany({
        where: { externalPostId: { in: mediaIds }, connection: { clientId } },
        select: { externalPostId: true, permalink: true, mediaUrl: true, thumbnailUrl: true, thumbnailStorageKey: true },
      })
    : [];
  const postByMediaId = new Map(posts.map((post) => [post.externalPostId, post]));

  const journeyAds: AdJourneyAd[] = [
    ...autoAds.map((ad) => {
      const post = ad.instagramMediaId ? postByMediaId.get(ad.instagramMediaId) : undefined;
      return {
        metaAdId: ad.metaAdId,
        sponsoredAdId: null,
        name: cleanAdName(ad.name),
        source: "meta" as const,
        thumbnailUrl: post ? (mediaThumbnailUrl(post.thumbnailStorageKey) ?? post.thumbnailUrl ?? post.mediaUrl) : null,
        permalink: post?.permalink ?? ad.previewUrl ?? null,
        campaignId: ad.campaignId,
        campaignName: ad.campaignName,
        objective: ad.campaignObjective,
        objectiveLabel: objectiveLabel(ad.campaignObjective),
        optimizationGoal: ad.optimizationGoal,
        effectiveStatus: ad.effectiveStatus,
        spend: ad.spend,
        currency,
        reach: ad.reach,
        impressions: ad.impressions,
        clicks: ad.clicks,
        result: adJourneyResult({
          objective: ad.campaignObjective,
          optimizationGoal: ad.optimizationGoal,
          actions: ad.actions,
          costPerActionType: ad.costPerActionType,
          spend: ad.spend,
          impressions: ad.impressions,
        }),
      };
    }),
    ...manualAds.map((ad) => ({
      metaAdId: ad.metaAdId,
      sponsoredAdId: ad.id,
      name: cleanAdName(ad.title ?? ad.socialPost?.caption),
      source: "manual" as const,
      thumbnailUrl: ad.socialPost ? (mediaThumbnailUrl(ad.socialPost.thumbnailStorageKey) ?? ad.socialPost.thumbnailUrl ?? ad.socialPost.mediaUrl) : null,
      permalink: ad.postUrl ?? ad.socialPost?.permalink ?? null,
      campaignId: null,
      campaignName: null,
      objective: null,
      objectiveLabel: "",
      optimizationGoal: null,
      effectiveStatus: null,
      spend: Number(ad.actualSpend),
      currency: ad.currency,
      reach: ad.paidReach ?? 0,
      impressions: ad.impressions ?? 0,
      clicks: ad.clicks ?? 0,
      result: adJourneyResult({
        objective: null,
        optimizationGoal: null,
        actions: null,
        costPerActionType: null,
        spend: Number(ad.actualSpend),
        impressions: ad.impressions ?? 0,
      }),
    })),
  ];

  // These names are printed in the client's PDF, so they never say how an ad was entered.
  const manualGroupName = autoAds.length > 0 ? "إعلانات أخرى" : "الإعلانات";
  const campaigns = new Map<string, AdJourneyCampaign>();
  for (const ad of journeyAds) {
    const key = ad.source === "manual" ? "manual" : (ad.campaignId ?? "uncategorized");
    const name = ad.source === "manual" ? manualGroupName : (ad.campaignName ?? "حملات Meta");
    const campaign = campaigns.get(key) ?? { key, name, objectiveLabel: ad.objectiveLabel, ads: [] };
    campaign.ads.push(ad);
    campaigns.set(key, campaign);
  }
  for (const campaign of campaigns.values()) campaign.ads.sort((a, b) => b.spend - a.spend);
  const orderedCampaigns = [...campaigns.values()].sort((a, b) => {
    if (a.key === "manual") return 1;
    if (b.key === "manual") return -1;
    const spend = (campaign: AdJourneyCampaign) => campaign.ads.reduce((total, ad) => total + ad.spend, 0);
    return spend(b) - spend(a);
  });

  const fx = await getAdCurrencyRates([currency, budget?.currency ?? null, ...manualAds.map((ad) => ad.currency)]);
  // After a failed Meta fetch only the manual spend is known, so there is no total to show.
  const summary = status === "ERROR" ? null : combinedSponsoredAdSummary(
    year,
    month,
    budget,
    manualAds.map((ad) => ({ metaAdId: ad.metaAdId, actualSpend: Number(ad.actualSpend), currency: ad.currency })),
    autoAds,
    currency,
    fx.rates,
  );

  return {
    year,
    month,
    status,
    currency,
    campaigns: orderedCampaigns,
    manualAds: manualAds.map(serializeSponsoredAd),
    totals: {
      adsCount: journeyAds.length,
      spendBhd: summary ? summary.totalActualSpend : null,
      reach: journeyAds.reduce((total, ad) => total + ad.reach, 0),
      impressions: journeyAds.reduce((total, ad) => total + ad.impressions, 0),
      clicks: journeyAds.reduce((total, ad) => total + ad.clicks, 0),
    },
    budget,
    summary,
    bhdRates: fx.rates,
    fxUpdatedAt: fx.updatedAt,
  };
}
