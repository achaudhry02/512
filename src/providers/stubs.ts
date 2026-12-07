import type { AmazonProvider, ProviderFailure } from "./types";

function unconfigured(id: "spapi" | "rainforest" | "openwebninja" | "manual", label: string, notes: string): AmazonProvider {
  const failure = (): ProviderFailure => ({
    ok: false,
    source: id,
    synthetic: false,
    code: "not_configured",
    message: `${label} is not connected. No data was invented.`,
    missing: ["credentials"],
  });
  return {
    meta: {
      id,
      label,
      configured: false,
      synthetic: false,
      capabilities: ["search", "product", "offers"],
      notes,
    },
    async searchProducts() {
      return failure();
    },
    async getProduct() {
      return failure();
    },
    async getOffers() {
      return failure();
    },
  };
}

export const spApiProvider = unconfigured(
  "spapi",
  "Amazon SP-API",
  "Catalog Items and Product Fees require SP_API_CLIENT_ID, SP_API_CLIENT_SECRET, and SP_API_REFRESH_TOKEN. Not called unless those are set in a future connection.",
);

export const rainforestProvider = unconfigured(
  "rainforest",
  "Rainforest API",
  "Requires RAINFOREST_API_KEY. Not called in this build.",
);

export const openWebNinjaProvider = unconfigured(
  "openwebninja",
  "OpenWeb Ninja",
  "Requires OPENWEB_NINJA_API_KEY. Not called in this build.",
);

export const manualProvider = unconfigured(
  "manual",
  "Manual dataset",
  "Loads only rows a user imports. An empty dataset stays unknown.",
);

export const PROVIDER_STUBS = [spApiProvider, rainforestProvider, openWebNinjaProvider, manualProvider];
