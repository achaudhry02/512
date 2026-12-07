import { getDemoProduct, searchDemoCatalog } from "@/demo/catalog";
import type { AmazonProvider, ProviderResult } from "./types";

export const demoProvider: AmazonProvider = {
  meta: {
    id: "demo",
    label: "Demo catalog",
    configured: true,
    synthetic: true,
    capabilities: ["search", "product", "offers", "sellers"],
    notes: "Synthetic products with DEMO labels. Not marketplace data.",
  },
  async searchProducts(query) {
    return ok(searchDemoCatalog(query));
  },
  async getProduct(asin) {
    const product = getDemoProduct(asin);
    if (!product) {
      return {
        ok: false,
        source: "demo",
        synthetic: false,
        code: "not_found",
        message: "No demo product for that ASIN. Live data was not invented.",
        missing: ["product"],
      };
    }
    return ok(product);
  },
  async getOffers(asin) {
    const product = getDemoProduct(asin);
    if (!product) {
      return {
        ok: false,
        source: "demo",
        synthetic: false,
        code: "not_found",
        message: "No demo offers for that ASIN.",
        missing: ["offers"],
      };
    }
    return ok(product);
  },
};

function ok<T>(data: T): ProviderResult<T> {
  return {
    ok: true,
    data,
    source: "demo",
    synthetic: true,
    cached: false,
    costUsd: 0,
    warnings: ["Synthetic demo data. Not mixed with live marketplace results."],
  };
}
