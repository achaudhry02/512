import type { ResearchDefaults } from "./types";

export interface HunterRow {
  price: number | null;
  monthlySales: number | null;
  salesGrain: "listing" | "variation" | "parent" | "unknown";
  fbaSellerCount: number | null;
  netProfit: number | null;
  roi: number | null;
  margin: number | null;
  amazonRetailPresent: boolean | null;
  hazmat: boolean | null;
  establishedBrand: boolean | null;
  sizeTier: "small_standard" | "large_standard" | "unknown" | "outside_model";
  weightOz: number | null;
  supplierCountry: string | null;
}

export function hunterFailures(row: HunterRow, defaults: ResearchDefaults): string[] {
  const reasons: string[] = [];
  if (row.price === null) reasons.push("Price is unknown.");
  else if (row.price < defaults.minPrice || row.price > defaults.maxPrice) {
    reasons.push(`Price is outside $${defaults.minPrice}–$${defaults.maxPrice}.`);
  }
  if (row.monthlySales === null || row.salesGrain !== "listing") {
    reasons.push("Listing-level monthly sales are unknown.");
  } else if (row.monthlySales < defaults.minMonthlySales) {
    reasons.push(`Listing sales are below ${defaults.minMonthlySales}.`);
  }
  if (row.fbaSellerCount === null) reasons.push("FBA seller count is unknown.");
  else if (row.fbaSellerCount < defaults.minFbaSellers || row.fbaSellerCount > defaults.maxFbaSellers) {
    reasons.push(`FBA sellers are outside ${defaults.minFbaSellers}–${defaults.maxFbaSellers}.`);
  }
  if (row.netProfit === null || row.roi === null || row.margin === null) {
    reasons.push("Profitability is unresolved.");
  } else {
    if (row.netProfit < defaults.minProfit) reasons.push(`Net profit is below $${defaults.minProfit}.`);
    if (row.roi < defaults.minRoi) reasons.push(`ROI is below ${Math.round(defaults.minRoi * 100)}%.`);
    if (row.margin < defaults.minMargin) reasons.push(`Margin is below ${Math.round(defaults.minMargin * 100)}%.`);
  }
  if (defaults.excludeAmazonRetail && row.amazonRetailPresent !== false) {
    reasons.push(row.amazonRetailPresent === null ? "Amazon Retail presence is unknown." : "Amazon Retail is present.");
  }
  if (defaults.requireNonhazardous && row.hazmat !== false) {
    reasons.push(row.hazmat === null ? "Hazard status is unknown." : "Item is hazardous.");
  }
  if (defaults.preferEstablishedBrands && row.establishedBrand === false) {
    reasons.push("Brand is not established.");
  }
  if (defaults.preferEstablishedBrands && row.establishedBrand === null) {
    reasons.push("Brand standing is unknown.");
  }
  if (defaults.preferSmallLight) {
    const light = row.sizeTier === "small_standard" || (row.sizeTier === "large_standard" && (row.weightOz ?? 999) <= 32);
    if (!light) reasons.push("Item is not small or light.");
  }
  if (defaults.requireUsWholesale && row.supplierCountry !== "US") {
    reasons.push(row.supplierCountry ? "Wholesale country is not the US." : "US wholesale source is unknown.");
  }
  return reasons;
}
