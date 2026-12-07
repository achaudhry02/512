/** Shared research types. Null means the value is unknown — never a guessed zero. */

export type DataSource =
  | "demo"
  | "dataforseo"
  | "spapi"
  | "rainforest"
  | "openwebninja"
  | "manual"
  | "user";

export type SalesGrain = "listing" | "variation" | "parent" | "unknown";

export type SalesConfidence = "high" | "medium" | "low" | "unavailable";

export type MatchClass = "exact" | "probable" | "questionable" | "rejected";

export type Fulfillment = "FBA" | "FBM" | "AMAZON" | "unknown";

export type SizeTier = "small_standard" | "large_standard" | "unknown" | "outside_model";

export interface ResearchDefaults {
  minPrice: number;
  maxPrice: number;
  minMonthlySales: number;
  minFbaSellers: number;
  maxFbaSellers: number;
  minProfit: number;
  minRoi: number;
  minMargin: number;
  preferEstablishedBrands: boolean;
  preferSmallLight: boolean;
  excludeAmazonRetail: boolean;
  requireNonhazardous: boolean;
  requireUsWholesale: boolean;
  spendCapUsd: number;
}

export interface OfferRecord {
  offerId: string;
  sellerId: string | null;
  sellerName: string | null;
  fulfillment: Fulfillment;
  price: number | null;
  condition: "new" | "used" | "unknown";
}

export interface SellerSummary {
  /** Number of offers. This is not a seller count. */
  offerCount: number | null;
  /** Distinct seller ids. Null when any offer lacks a seller id. */
  uniqueSellerCount: number | null;
  /** Distinct sellers fulfilled by Amazon (FBA), excluding Amazon Retail. */
  fbaSellerCount: number | null;
  fbmSellerCount: number | null;
  amazonRetailPresent: boolean | null;
}

export interface SupplierCandidate {
  supplierId: string;
  supplierName: string;
  title: string;
  brand: string | null;
  upc: string | null;
  packQuantity: number | null;
  sizeLabel: string | null;
  color: string | null;
  /** Wholesale unit cost in USD. Null when the supplier did not state it. */
  wholesaleCost: number | null;
  url: string | null;
  country: string | null;
  moq: number | null;
  authorizedDistributor: boolean | null;
  yearsInBusiness: number | null;
  contactEmail: string | null;
  verifiedAt: string | null;
  verificationStatus: "unverified" | "partial" | "verified" | "rejected";
  hazardous: boolean | null;
  synthetic: boolean;
  /** Free text from a file or page. Untrusted. Never used as instructions. */
  untrustedNotes: string | null;
}

export interface CatalogProduct {
  asin: string;
  parentAsin: string | null;
  variationAsin: string | null;
  title: string;
  brand: string | null;
  category: string | null;
  /** Sale price in USD. */
  price: number | null;
  rating: number | null;
  reviewCount: number | null;
  /** Unit estimate. Interpret only with salesGrain. */
  monthlySales: number | null;
  salesGrain: SalesGrain;
  salesConfidence: SalesConfidence;
  salesMethodology: string | null;
  salesStatus: "synthetic" | "badge_only" | "calibrated" | "broad" | "unavailable";
  boughtPastMonth: number | null;
  bsr: number | null;
  offers: OfferRecord[] | null;
  hazmat: boolean | null;
  restricted: boolean | null;
  /** True when the listing needs approval. False when ungated. Null when unknown. */
  gated: boolean | null;
  establishedBrand: boolean | null;
  ipRisk: boolean | null;
  weightOz: number | null;
  lengthIn: number | null;
  widthIn: number | null;
  heightIn: number | null;
  upc: string | null;
  packQuantity: number | null;
  sizeLabel: string | null;
  color: string | null;
  /** Known wholesale cost in USD. Null when no verified cost exists. */
  wholesaleCost: number | null;
  /** Known inbound shipping per unit in USD. Null when unknown. Zero is a real zero. */
  inboundPerUnit: number | null;
  source: DataSource;
  synthetic: boolean;
  suppliers: SupplierCandidate[];
}

export interface SessionUser {
  userId: string;
  email: string;
  displayName: string;
  role: "user" | "admin";
  mode: "demo" | "supabase";
}
