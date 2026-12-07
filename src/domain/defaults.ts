import type { ResearchDefaults } from "./types";

/** Configurable research defaults from the product brief. */
export const DEFAULT_RESEARCH: ResearchDefaults = {
  minPrice: 12,
  maxPrice: 60,
  minMonthlySales: 300,
  minFbaSellers: 2,
  maxFbaSellers: 8,
  minProfit: 3,
  minRoi: 0.35,
  minMargin: 0.2,
  preferEstablishedBrands: true,
  preferSmallLight: true,
  excludeAmazonRetail: true,
  requireNonhazardous: true,
  requireUsWholesale: true,
  spendCapUsd: 25,
};

export const DEFAULT_QUOTA = {
  analysesPerMonth: 25,
  scanRowsPerMonth: 50,
  scansPerMonth: 1,
  trackedProducts: 5,
  alerts: 3,
} as const;
