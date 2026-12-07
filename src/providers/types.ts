import type { CatalogProduct, DataSource } from "@/domain/types";

export type ProviderCapability =
  | "search"
  | "product"
  | "offers"
  | "sellers"
  | "fees";

export interface ProviderMeta {
  id: DataSource;
  label: string;
  configured: boolean;
  synthetic: boolean;
  capabilities: ProviderCapability[];
  notes: string;
}

export interface ProviderSuccess<T> {
  ok: true;
  data: T;
  source: DataSource;
  synthetic: boolean;
  cached: boolean;
  costUsd: number;
  warnings: string[];
}

export interface ProviderFailure {
  ok: false;
  source: DataSource;
  synthetic: false;
  code: "not_configured" | "not_found" | "rate_limited" | "quota" | "spend_cap" | "upstream" | "invalid";
  message: string;
  missing: string[];
}

export type ProviderResult<T> = ProviderSuccess<T> | ProviderFailure;

export interface AmazonProvider {
  meta: ProviderMeta;
  searchProducts(query: string): Promise<ProviderResult<CatalogProduct[]>>;
  getProduct(asin: string): Promise<ProviderResult<CatalogProduct>>;
  getOffers(asin: string): Promise<ProviderResult<CatalogProduct>>;
}
