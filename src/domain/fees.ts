import { toCents } from "./money";
import type { SizeTier } from "./types";

/**
 * Modeled US FBA schedule.
 * This is not an Amazon fee preview. Live fees require SP-API Product Fees.
 * Amounts are cents. Referral rates are category-specific; an unlisted category
 * stays unknown rather than defaulting to 15%.
 */
export const FEE_MODEL_VERSION = "us-fba-modeled-2025-10";

/** Non-peak standard-size monthly storage, cents per cubic foot ($0.78). */
const STORAGE_CENTS_PER_CUFT = 78;

const REFERRAL_RATES: Record<string, number> = {
  "home & kitchen": 0.15,
  kitchen: 0.15,
  sports: 0.15,
  "sports & outdoors": 0.15,
  toys: 0.15,
  "toys & games": 0.15,
  office: 0.15,
  "office products": 0.15,
  electronics: 0.08,
  beauty: 0.08,
  "health & household": 0.15,
  health: 0.15,
  grocery: 0.08,
  "pet supplies": 0.15,
  clothing: 0.17,
};

export interface FeeInput {
  priceCents: number | null;
  category: string | null;
  weightOz: number | null;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  inboundCents: number | null;
}

export interface FeeEstimate {
  modelVersion: string;
  source: "modeled_schedule";
  referralRate: number | null;
  referralCents: number | null;
  fulfillmentCents: number | null;
  storageCents: number | null;
  closingCents: number | null;
  inboundCents: number | null;
  sizeTier: SizeTier;
  limitations: string[];
  missing: string[];
  /** True when every component used in net profit is a number, including a known zero. */
  complete: boolean;
}

export function normalizeCategory(category: string | null): string | null {
  if (!category) return null;
  const value = category.trim().toLowerCase();
  return value.length ? value : null;
}

export function referralRateFor(category: string | null, priceCents: number | null): number | null {
  const key = normalizeCategory(category);
  if (!key) return null;
  if (key === "grocery") {
    if (priceCents === null) return null;
    return priceCents <= 1500 ? 0.08 : 0.15;
  }
  return REFERRAL_RATES[key] ?? null;
}

export function classifySize(
  weightOz: number | null,
  lengthIn: number | null,
  widthIn: number | null,
  heightIn: number | null,
): SizeTier {
  if (weightOz === null || lengthIn === null || widthIn === null || heightIn === null) {
    return "unknown";
  }
  const dims = [lengthIn, widthIn, heightIn].sort((a, b) => b - a);
  const longest = dims[0]!;
  const median = dims[1]!;
  const shortest = dims[2]!;
  if (longest <= 15 && median <= 12 && shortest <= 0.75 && weightOz <= 16) {
    return "small_standard";
  }
  if (longest <= 18 && median <= 14 && shortest <= 8 && weightOz <= 320) {
    return "large_standard";
  }
  return "outside_model";
}

/** Small standard fulfillment by weight band, in cents. */
function smallStandardCents(weightOz: number): number {
  const bands: Array<[number, number]> = [
    [2, 306],
    [4, 315],
    [6, 324],
    [8, 333],
    [10, 343],
    [12, 353],
    [14, 360],
    [16, 365],
  ];
  for (const [max, fee] of bands) {
    if (weightOz <= max) return fee;
  }
  return 365;
}

/** Large standard fulfillment by weight band, in cents. Above 3 lb, +16 cents per 4 oz. */
function largeStandardCents(weightOz: number): number | null {
  const bands: Array<[number, number]> = [
    [4, 368],
    [8, 390],
    [12, 415],
    [16, 455],
    [20, 499],
    [24, 537],
    [28, 552],
    [32, 577],
    [36, 587],
    [40, 605],
    [44, 621],
    [48, 662],
  ];
  for (const [max, fee] of bands) {
    if (weightOz <= max) return fee;
  }
  if (weightOz <= 320) {
    const extra = Math.ceil((weightOz - 48) / 4);
    return 662 + extra * 16;
  }
  return null;
}

export function fulfillmentCents(
  tier: SizeTier,
  weightOz: number | null,
): number | null {
  if (tier === "unknown" || tier === "outside_model" || weightOz === null) return null;
  if (tier === "small_standard") return smallStandardCents(weightOz);
  return largeStandardCents(weightOz);
}

/**
 * One month of standard-size storage allocated to each unit sold.
 * Returns null when dimensions are missing. Does not invent a cube.
 */
export function storageCents(
  lengthIn: number | null,
  widthIn: number | null,
  heightIn: number | null,
): number | null {
  if (lengthIn === null || widthIn === null || heightIn === null) return null;
  if (lengthIn <= 0 || widthIn <= 0 || heightIn <= 0) return null;
  const cubicFeet = (lengthIn * widthIn * heightIn) / 1728;
  return Math.round(cubicFeet * STORAGE_CENTS_PER_CUFT);
}

export function estimateFees(input: FeeInput): FeeEstimate {
  const missing: string[] = [];
  const limitations = [
    "Modeled US schedule. Not an Amazon Product Fees preview.",
    "Minimum referral fees are not modeled.",
    "Peak storage and oversize tiers are unknown in this schedule.",
  ];
  const sizeTier = classifySize(input.weightOz, input.lengthIn, input.widthIn, input.heightIn);
  const referralRate = referralRateFor(input.category, input.priceCents);
  const referralCents =
    input.priceCents === null || referralRate === null
      ? null
      : Math.round(input.priceCents * referralRate);
  const fulfillment = fulfillmentCents(sizeTier, input.weightOz);
  const storage = sizeTier === "outside_model" ? null : storageCents(input.lengthIn, input.widthIn, input.heightIn);
  const closingCents = referralRate === null ? null : 0;
  const inboundCents = input.inboundCents;

  if (input.priceCents === null) missing.push("price");
  if (referralRate === null) missing.push("referral_rate");
  if (fulfillment === null) missing.push("fulfillment_fee");
  if (storage === null) missing.push("storage_fee");
  if (inboundCents === null) missing.push("inbound_shipping");

  const complete = missing.length === 0;
  return {
    modelVersion: FEE_MODEL_VERSION,
    source: "modeled_schedule",
    referralRate,
    referralCents,
    fulfillmentCents: fulfillment,
    storageCents: storage,
    closingCents,
    inboundCents,
    sizeTier,
    limitations,
    missing,
    complete,
  };
}

export function dollarsToCentsOrNull(value: number | null): number | null {
  if (value === null) return null;
  return toCents(value);
}
