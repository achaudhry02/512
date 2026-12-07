import type { ResearchDefaults, SalesConfidence, SalesGrain, SizeTier } from "./types";

/**
 * Opportunity score weights. They sum to 100.
 * Critical factors must all be known before a 0–100 score is published.
 * Unknown inputs are not given a favorable partial score.
 */
export const SCORE_WEIGHTS = {
  demand: 20,
  competition: 15,
  profitability: 25,
  priceFit: 10,
  reviews: 8,
  offerHealth: 7,
  brand: 8,
  logistics: 7,
} as const;

export type ScoreFactorId = keyof typeof SCORE_WEIGHTS;

export interface ScoreFactor {
  id: ScoreFactorId;
  weight: number;
  /** 0–100 factor score. Null when the input is unknown. */
  value: number | null;
  critical: boolean;
  reason: string;
}

export type ScoreBand = "excellent" | "strong" | "moderate" | "weak" | "avoid";

export interface ScoreInput {
  monthlySales: number | null;
  salesGrain: SalesGrain;
  salesConfidence: SalesConfidence;
  salesStatus: "synthetic" | "badge_only" | "calibrated" | "broad" | "unavailable";
  fbaSellerCount: number | null;
  price: number | null;
  netProfit: number | null;
  roi: number | null;
  margin: number | null;
  profitComplete: boolean;
  reviewCount: number | null;
  amazonRetailPresent: boolean | null;
  establishedBrand: boolean | null;
  ipRisk: boolean | null;
  sizeTier: SizeTier;
  weightOz: number | null;
  hazmat: boolean | null;
}

export interface ScoreResult {
  complete: boolean;
  score: number | null;
  band: ScoreBand | null;
  missing: string[];
  factors: ScoreFactor[];
}

const UNKNOWN_FACTOR = 25;

export function bandFor(score: number): ScoreBand {
  if (score >= 85) return "excellent";
  if (score >= 70) return "strong";
  if (score >= 55) return "moderate";
  if (score >= 40) return "weak";
  return "avoid";
}

function demandFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "demand" as const, weight: SCORE_WEIGHTS.demand, critical: true };
  const listingReady =
    input.monthlySales !== null &&
    input.salesGrain === "listing" &&
    input.salesConfidence !== "unavailable" &&
    input.salesStatus !== "unavailable";
  if (!listingReady) {
    const reason =
      input.salesGrain === "variation"
        ? "Only a variation-level sales figure is available. Listing demand is unknown."
        : input.salesStatus === "unavailable" || input.salesConfidence === "unavailable"
          ? "Sales estimate is uncalibrated or unavailable."
          : "Listing-level monthly sales are unknown.";
    return { ...base, value: null, reason };
  }
  const sales = input.monthlySales as number;
  let value = 20;
  let reason = "Under 100 estimated listing sales.";
  if (sales >= 300 && sales <= 2000) {
    value = 100;
    reason = "Listing sales are inside the 300–2,000 target.";
  } else if (sales > 2000 && sales <= 5000) {
    value = 70;
    reason = "Listing sales are above 2,000.";
  } else if (sales > 5000) {
    value = 45;
    reason = "Very high listing sales increase operational risk.";
  } else if (sales >= 200) {
    value = 60;
    reason = "Listing sales are below the 300 target.";
  } else if (sales >= 100) {
    value = 35;
    reason = "Listing sales are well below the 300 target.";
  }
  return { ...base, value, reason };
}

function competitionFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "competition" as const, weight: SCORE_WEIGHTS.competition, critical: true };
  if (input.fbaSellerCount === null) {
    return {
      ...base,
      value: null,
      reason: "Unique FBA seller count is unknown. Offer count is not used as a substitute.",
    };
  }
  const n = input.fbaSellerCount;
  if (n >= 2 && n <= 8) return { ...base, value: 100, reason: "FBA seller count is inside 2–8." };
  if (n === 1) return { ...base, value: 55, reason: "Only one FBA seller." };
  if (n === 0) return { ...base, value: 30, reason: "No FBA sellers were identified." };
  if (n <= 12) return { ...base, value: 50, reason: "FBA seller count is above 8." };
  if (n <= 20) return { ...base, value: 25, reason: "FBA seller count is crowded." };
  return { ...base, value: 10, reason: "FBA seller count is heavily crowded." };
}

function profitFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "profitability" as const, weight: SCORE_WEIGHTS.profitability, critical: true };
  if (!input.profitComplete || input.netProfit === null || input.roi === null || input.margin === null) {
    return { ...base, value: null, reason: "Profit, ROI, or margin is unresolved." };
  }
  const hits = [
    input.netProfit >= 3,
    input.roi >= 0.35,
    input.margin >= 0.2,
  ].filter(Boolean).length;
  if (input.netProfit <= 0) return { ...base, value: 0, reason: "Net profit is not positive." };
  if (hits === 3) return { ...base, value: 100, reason: "Profit, ROI, and margin meet the defaults." };
  if (hits === 2) return { ...base, value: 70, reason: "Two of three profit targets are met." };
  if (hits === 1) return { ...base, value: 40, reason: "One profit target is met." };
  return { ...base, value: 20, reason: "Profit is positive and below the targets." };
}

function priceFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "priceFit" as const, weight: SCORE_WEIGHTS.priceFit, critical: false };
  if (input.price === null) return { ...base, value: null, reason: "Price is unknown." };
  if (input.price >= 12 && input.price <= 60) return { ...base, value: 100, reason: "Price is inside $12–$60." };
  if ((input.price >= 8 && input.price < 12) || (input.price > 60 && input.price <= 80)) {
    return { ...base, value: 50, reason: "Price is just outside $12–$60." };
  }
  return { ...base, value: 20, reason: "Price is far outside $12–$60." };
}

function reviewFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "reviews" as const, weight: SCORE_WEIGHTS.reviews, critical: false };
  if (input.reviewCount === null) {
    return { ...base, value: UNKNOWN_FACTOR, reason: "Review count is unknown and is not treated as favorable." };
  }
  if (input.reviewCount >= 50 && input.reviewCount <= 500) {
    return { ...base, value: 100, reason: "Review count shows an established listing without an extreme moat." };
  }
  if (input.reviewCount > 500 && input.reviewCount <= 2000) {
    return { ...base, value: 75, reason: "Review count is a meaningful moat." };
  }
  if (input.reviewCount > 2000) return { ...base, value: 45, reason: "Review count is a high barrier." };
  return { ...base, value: 30, reason: "Review count is low." };
}

function offerFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "offerHealth" as const, weight: SCORE_WEIGHTS.offerHealth, critical: false };
  if (input.amazonRetailPresent === null) {
    return { ...base, value: UNKNOWN_FACTOR, reason: "Amazon Retail presence is unknown and is not treated as favorable." };
  }
  if (input.amazonRetailPresent) return { ...base, value: 10, reason: "Amazon Retail is on the listing." };
  return { ...base, value: 100, reason: "Amazon Retail is not on the listing." };
}

function brandFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "brand" as const, weight: SCORE_WEIGHTS.brand, critical: false };
  if (input.ipRisk === true) return { ...base, value: 0, reason: "IP risk was flagged." };
  if (input.ipRisk === null) {
    return { ...base, value: UNKNOWN_FACTOR, reason: "IP risk is unknown and is not treated as favorable." };
  }
  if (input.establishedBrand === null) {
    return { ...base, value: UNKNOWN_FACTOR, reason: "Brand standing is unknown and is not treated as favorable." };
  }
  if (input.establishedBrand) return { ...base, value: 90, reason: "Brand is marked established." };
  return { ...base, value: 35, reason: "Brand is not established." };
}

function logisticsFactor(input: ScoreInput): ScoreFactor {
  const base = { id: "logistics" as const, weight: SCORE_WEIGHTS.logistics, critical: false };
  if (input.hazmat === true) return { ...base, value: 0, reason: "Hazardous goods." };
  if (input.sizeTier === "unknown" || input.sizeTier === "outside_model") {
    return { ...base, value: UNKNOWN_FACTOR, reason: "Size tier is unknown and is not treated as favorable." };
  }
  if (input.sizeTier === "small_standard") return { ...base, value: 100, reason: "Small standard size." };
  if ((input.weightOz ?? 999) <= 32) return { ...base, value: 80, reason: "Large standard at or under 2 lb." };
  return { ...base, value: 50, reason: "Large standard over 2 lb." };
}

export function scoreOpportunity(input: ScoreInput): ScoreResult {
  const factors = [
    demandFactor(input),
    competitionFactor(input),
    profitFactor(input),
    priceFactor(input),
    reviewFactor(input),
    offerFactor(input),
    brandFactor(input),
    logisticsFactor(input),
  ];
  const missing: string[] = factors.filter((factor) => factor.critical && factor.value === null).map((factor) => factor.id);
  if (input.hazmat === null) missing.push("hazmat");
  const complete = missing.length === 0;
  if (!complete) {
    return { complete: false, score: null, band: null, missing, factors };
  }
  const raw = factors.reduce((sum, factor) => sum + ((factor.value ?? 0) * factor.weight) / 100, 0);
  const score = Math.max(0, Math.min(100, Math.round(raw)));
  return { complete: true, score, band: bandFor(score), missing: [], factors };
}

export function meetsProfitTargets(
  netProfit: number | null,
  roi: number | null,
  margin: number | null,
  defaults: ResearchDefaults,
): boolean {
  return (
    netProfit !== null &&
    roi !== null &&
    margin !== null &&
    netProfit >= defaults.minProfit &&
    roi >= defaults.minRoi &&
    margin >= defaults.minMargin
  );
}
