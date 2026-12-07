import type { CatalogProduct, OfferRecord } from "@/domain/types";
import { estimateMonthlySales } from "@/domain/sales";

/**
 * Maps only fields present on a DataForSEO Amazon ASIN or products payload.
 * Missing fields stay null. This function does not fill gaps.
 */
export function mapDataForSeoProduct(item: Record<string, unknown>): CatalogProduct | null {
  const asin = stringOf(item.data_asin) ?? stringOf(item.asin);
  const title = stringOf(item.title);
  if (!asin || !title) return null;

  const rating = isRecord(item.rating) ? numberOf(item.rating.value) : null;
  const reviewCount = isRecord(item.rating) ? numberOf(item.rating.votes_count) : null;
  const categories = Array.isArray(item.categories) ? item.categories : [];
  const category = categories
    .map((entry) => (isRecord(entry) ? stringOf(entry.category) : null))
    .filter((value): value is string => Boolean(value))
    .at(-1) ?? null;

  const info = productInfo(item.product_information);
  const bought = numberOf(item.bought_past_month);
  const sales = estimateMonthlySales({
    boughtPastMonth: bought,
    bsr: null,
    category,
    grain: "listing",
    calibration: [],
    synthetic: false,
    syntheticUnits: null,
  });

  return {
    asin,
    parentAsin: stringOf(item.parent_asin),
    variationAsin: null,
    title,
    brand: info.brand,
    category,
    price: numberOf(item.price_from),
    rating,
    reviewCount,
    monthlySales: sales.conservative,
    salesGrain: sales.conservative === null ? "unknown" : "listing",
    salesConfidence: sales.confidence,
    salesMethodology: sales.methodology,
    salesStatus: sales.status,
    boughtPastMonth: bought,
    bsr: null,
    offers: null,
    hazmat: null,
    restricted: null,
    gated: null,
    establishedBrand: null,
    ipRisk: null,
    weightOz: info.weightOz,
    lengthIn: info.lengthIn,
    widthIn: info.widthIn,
    heightIn: info.heightIn,
    upc: info.upc,
    packQuantity: info.packQuantity,
    sizeLabel: null,
    color: null,
    wholesaleCost: null,
    inboundPerUnit: null,
    source: "dataforseo",
    synthetic: false,
    suppliers: [],
  };
}

export function mapDataForSeoOffers(items: unknown[]): OfferRecord[] {
  const offers: OfferRecord[] = [];
  items.forEach((item, index) => {
    if (!isRecord(item)) return;
    const price = numberOf(item.price) ?? numberOf(item.price_from);
    const sellerName = stringOf(item.seller_name) ?? stringOf(item.merchant_name);
    const sellerId = stringOf(item.seller_id) ?? stringOf(item.merchant_id);
    const rawFulfillment = (stringOf(item.fulfillment) ?? stringOf(item.ships_from) ?? "").toLowerCase();
    let fulfillment: OfferRecord["fulfillment"] = "unknown";
    if (sellerName?.toLowerCase() === "amazon.com" || rawFulfillment.includes("amazon retail")) fulfillment = "AMAZON";
    else if (rawFulfillment.includes("fba") || rawFulfillment.includes("amazon")) fulfillment = "FBA";
    else if (rawFulfillment.includes("fbm") || rawFulfillment.includes("merchant")) fulfillment = "FBM";
    offers.push({
      offerId: stringOf(item.offer_id) ?? `offer-${index + 1}`,
      sellerId,
      sellerName,
      fulfillment,
      price,
      condition: "unknown",
    });
  });
  return offers;
}

function productInfo(value: unknown): {
  brand: string | null;
  upc: string | null;
  weightOz: number | null;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  packQuantity: number | null;
} {
  const body = flattenInfo(value);
  return {
    brand: body["brand"] ?? body["manufacturer"] ?? null,
    upc: firstToken(body["upc"]),
    weightOz: weightToOz(body["item weight"] ?? body["weight"]),
    lengthIn: null,
    widthIn: null,
    heightIn: null,
    packQuantity: null,
  };
}

function flattenInfo(value: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!Array.isArray(value)) return out;
  for (const section of value) {
    if (!isRecord(section) || !isRecord(section.body)) continue;
    for (const [key, raw] of Object.entries(section.body)) {
      if (typeof raw === "string" || typeof raw === "number") {
        out[key.trim().toLowerCase()] = String(raw);
      }
    }
  }
  return out;
}

function firstToken(value: string | undefined): string | null {
  if (!value) return null;
  const token = value.split(/\s+/)[0];
  return token && /\d/.test(token) ? token : null;
}

function weightToOz(value: string | undefined): number | null {
  if (!value) return null;
  const match = value.match(/([\d.]+)\s*(pounds|pound|lbs|lb|ounces|ounce|oz)/i);
  if (!match) return null;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount)) return null;
  const unit = match[2]!.toLowerCase();
  if (unit.startsWith("oz") || unit.startsWith("ounce")) return amount;
  return amount * 16;
}

function stringOf(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function numberOf(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
