import type { ResearchDefaults } from "./types";
import type { CatalogProduct } from "./types";
import { dollarsToCentsOrNull, estimateFees } from "./fees";
import { hunterFailures } from "./filters";
import { bestMatch, matchSuppliers, type MatchResult } from "./match";
import { fromCents } from "./money";
import { calculateProfit, type ProfitResult } from "./profit";
import { scoreOpportunity, type ScoreResult } from "./score";
import { summarizeOffers } from "./sellers";
import type { SellerSummary } from "./types";
import type { SizeTier } from "./types";

export interface PurchaseDecision {
  purchaseReady: boolean;
  /** True only for a fully gated synthetic scenario. Never a live buy signal by itself. */
  demoScenario: boolean;
  blocks: string[];
  warnings: string[];
}

export interface Analysis {
  product: CatalogProduct;
  sellers: SellerSummary;
  fees: ReturnType<typeof estimateFees>;
  profit: ProfitResult;
  score: ScoreResult;
  matches: MatchResult[];
  chosenMatch: MatchResult | null;
  decision: PurchaseDecision;
  hunterReasons: string[];
  netProfitDollars: number | null;
  roi: number | null;
  margin: number | null;
}

function decisionFor(args: {
  product: CatalogProduct;
  profit: ProfitResult;
  score: ScoreResult;
  sellers: SellerSummary;
  sizeTier: SizeTier;
  chosen: MatchResult | null;
  defaults: ResearchDefaults;
  feeSourceLive: boolean;
}): PurchaseDecision {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const { product, profit, score, sellers, chosen, defaults } = args;

  if (!profit.complete || profit.netCents === null || profit.roi === null || profit.margin === null) {
    blocks.push("Essential profitability is unresolved.");
  } else {
    const net = fromCents(profit.netCents);
    if (net < defaults.minProfit) blocks.push(`Net profit is below $${defaults.minProfit}.`);
    if (profit.roi < defaults.minRoi) blocks.push(`ROI is below ${Math.round(defaults.minRoi * 100)}%.`);
    if (profit.margin < defaults.minMargin) blocks.push(`Margin is below ${Math.round(defaults.minMargin * 100)}%.`);
  }
  if (!score.complete || score.score === null) blocks.push("Opportunity score is incomplete.");
  else if (score.score < 70) blocks.push("Opportunity score is below the strong band.");

  if (product.price === null || product.price < defaults.minPrice || product.price > defaults.maxPrice) {
    blocks.push("Price is unknown or outside the configured band.");
  }
  if (product.salesGrain !== "listing" || product.monthlySales === null || product.salesStatus === "unavailable") {
    blocks.push("Listing-level sales are unresolved. Variation sales are not treated as listing demand.");
  } else if (product.monthlySales < defaults.minMonthlySales) {
    blocks.push(`Listing sales are below ${defaults.minMonthlySales}.`);
  }
  if (sellers.fbaSellerCount === null) blocks.push("Unique FBA seller count is unresolved.");
  else if (sellers.fbaSellerCount < defaults.minFbaSellers || sellers.fbaSellerCount > defaults.maxFbaSellers) {
    blocks.push(`FBA sellers are outside ${defaults.minFbaSellers}–${defaults.maxFbaSellers}.`);
  }
  if (product.hazmat !== false) blocks.push(product.hazmat === null ? "Hazard status is unresolved." : "Item is hazardous.");
  if (product.restricted !== false) {
    blocks.push(product.restricted === null ? "Restriction status is unresolved." : "Listing is restricted.");
  }
  if (product.gated !== false) {
    blocks.push(product.gated === null ? "Ungate eligibility is unresolved." : "Listing is gated.");
  }
  if (defaults.excludeAmazonRetail && sellers.amazonRetailPresent !== false) {
    blocks.push(
      sellers.amazonRetailPresent === null ? "Amazon Retail presence is unresolved." : "Amazon Retail is on the listing.",
    );
  }
  if (product.ipRisk !== false) {
    blocks.push(product.ipRisk === null ? "IP risk is unresolved." : "IP risk was flagged.");
  }
  if (!chosen || chosen.matchClass !== "exact") {
    blocks.push("No exact wholesale match.");
  } else {
    if (defaults.requireUsWholesale && chosen.country !== "US") {
      blocks.push(chosen.country ? "Exact match is not a US wholesale source." : "Wholesale country is unresolved.");
    }
    if (chosen.wholesaleCost === null) blocks.push("Exact match has no wholesale price.");
  }
  if (!args.feeSourceLive) {
    if (product.synthetic) {
      warnings.push("DEMO fees use the modeled schedule. This scenario is not a live purchase instruction.");
    } else {
      blocks.push("Amazon fee preview is unresolved. Modeled fees are not enough for a purchase-ready result.");
    }
  }
  if (product.synthetic) {
    warnings.push("Synthetic demo data. Do not buy from this result.");
  }
  if (defaults.preferEstablishedBrands && product.establishedBrand !== true) {
    warnings.push("Established-brand preference is not confirmed.");
  }

  return {
    purchaseReady: blocks.length === 0,
    demoScenario: product.synthetic && blocks.length === 0,
    blocks,
    warnings,
  };
}

export function analyzeProduct(
  product: CatalogProduct,
  defaults: ResearchDefaults,
  options?: { feeSourceLive?: boolean },
): Analysis {
  const sellers = summarizeOffers(product.offers);
  const matches = matchSuppliers(product);
  const chosen = bestMatch(matches);
  const costDollars =
    chosen?.matchClass === "exact" && chosen.wholesaleCost !== null ? chosen.wholesaleCost : product.wholesaleCost;
  const fees = estimateFees({
    priceCents: dollarsToCentsOrNull(product.price),
    category: product.category,
    weightOz: product.weightOz,
    lengthIn: product.lengthIn,
    widthIn: product.widthIn,
    heightIn: product.heightIn,
    inboundCents: dollarsToCentsOrNull(product.inboundPerUnit),
  });
  const profit = calculateProfit({
    priceCents: dollarsToCentsOrNull(product.price),
    costCents: dollarsToCentsOrNull(costDollars),
    referralRate: fees.referralRate,
    fulfillmentCents: fees.fulfillmentCents,
    storageCents: fees.storageCents,
    closingCents: fees.closingCents,
    inboundCents: fees.inboundCents,
  });
  const netProfitDollars = profit.netCents === null ? null : fromCents(profit.netCents);
  const score = scoreOpportunity({
    monthlySales: product.monthlySales,
    salesGrain: product.salesGrain,
    salesConfidence: product.salesConfidence,
    salesStatus: product.salesStatus,
    fbaSellerCount: sellers.fbaSellerCount,
    price: product.price,
    netProfit: netProfitDollars,
    roi: profit.roi,
    margin: profit.margin,
    profitComplete: profit.complete,
    reviewCount: product.reviewCount,
    amazonRetailPresent: sellers.amazonRetailPresent,
    establishedBrand: product.establishedBrand,
    ipRisk: product.ipRisk,
    sizeTier: fees.sizeTier,
    weightOz: product.weightOz,
    hazmat: product.hazmat,
  });
  const decision = decisionFor({
    product,
    profit,
    score,
    sellers,
    sizeTier: fees.sizeTier,
    chosen,
    defaults,
    feeSourceLive: options?.feeSourceLive === true,
  });
  const hunterReasons = hunterFailures(
    {
      price: product.price,
      monthlySales: product.monthlySales,
      salesGrain: product.salesGrain,
      fbaSellerCount: sellers.fbaSellerCount,
      netProfit: netProfitDollars,
      roi: profit.roi,
      margin: profit.margin,
      amazonRetailPresent: sellers.amazonRetailPresent,
      hazmat: product.hazmat,
      establishedBrand: product.establishedBrand,
      sizeTier: fees.sizeTier,
      weightOz: product.weightOz,
      supplierCountry: chosen?.matchClass === "exact" ? chosen.country : null,
    },
    defaults,
  );

  return {
    product,
    sellers,
    fees,
    profit,
    score,
    matches,
    chosenMatch: chosen,
    decision,
    hunterReasons,
    netProfitDollars,
    roi: profit.roi,
    margin: profit.margin,
  };
}
