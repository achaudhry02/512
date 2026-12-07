import type { CatalogProduct } from "@/domain/types";
import { mapDataForSeoOffers, mapDataForSeoProduct } from "./dataforseo-map";
import { GovernorError, ProviderGovernor, withBackoff } from "./governor";
import type { AmazonProvider, ProviderFailure, ProviderResult } from "./types";

/** DataForSEO live Amazon page cost, published at about $0.005. */
const LIVE_PAGE_USD = 0.005;

export function dataForSeoConfigured(): boolean {
  return Boolean(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD);
}

export function createDataForSeoProvider(governor: ProviderGovernor): AmazonProvider {
  return {
    meta: {
      id: "dataforseo",
      label: "DataForSEO Amazon",
      configured: dataForSeoConfigured(),
      synthetic: false,
      capabilities: ["search", "product", "offers", "sellers"],
      notes: "Merchant API live endpoints. Fields absent from the payload stay unknown.",
    },
    async searchProducts(query) {
      return run("search", query, LIVE_PAGE_USD, async () => {
        const payload = await postLive("/v3/merchant/amazon/products/live/advanced", {
          keyword: query,
          location_code: 2840,
          language_code: "en_US",
        });
        return itemsOf(payload)
          .map((item) => mapDataForSeoProduct(item))
          .filter((item): item is CatalogProduct => item !== null);
      });
    },
    async getProduct(asin) {
      return run("product", asin, LIVE_PAGE_USD, async () => {
        const payload = await postLive("/v3/merchant/amazon/asin/live/advanced", {
          asin,
          location_code: 2840,
          language_code: "en_US",
        });
        const product = itemsOf(payload).map((item) => mapDataForSeoProduct(item)).find(Boolean) ?? null;
        if (!product) throw new NotFound();
        return product;
      });
    },
    async getOffers(asin) {
      return run("offers", asin, LIVE_PAGE_USD * 2, async () => {
        const [productPayload, sellerPayload] = await Promise.all([
          postLive("/v3/merchant/amazon/asin/live/advanced", {
            asin,
            location_code: 2840,
            language_code: "en_US",
          }),
          postLive("/v3/merchant/amazon/sellers/live/advanced", {
            asin,
            location_code: 2840,
            language_code: "en_US",
          }),
        ]);
        const product = itemsOf(productPayload).map((item) => mapDataForSeoProduct(item)).find(Boolean) ?? null;
        if (!product) throw new NotFound();
        product.offers = mapDataForSeoOffers(itemsOf(sellerPayload));
        return product;
      });
    },
  };

  async function run<T>(operation: string, keyPart: string, costUsd: number, fn: () => Promise<T>): Promise<ProviderResult<T>> {
    if (!dataForSeoConfigured()) return notConfigured();
    try {
      const result = await governor.run(`dataforseo:${operation}:${keyPart}`, costUsd, () =>
        withBackoff(fn, {
          retries: 3,
          retryOn: (error) => error instanceof UpstreamStatus && (error.status === 429 || error.status >= 500),
        }),
      );
      return {
        ok: true,
        data: result.value,
        source: "dataforseo",
        synthetic: false,
        cached: result.cached,
        costUsd: result.costUsd,
        warnings: [],
      };
    } catch (error) {
      if (error instanceof GovernorError) {
        return { ok: false, source: "dataforseo", synthetic: false, code: error.code, message: error.message, missing: [] };
      }
      if (error instanceof NotFound) {
        return {
          ok: false,
          source: "dataforseo",
          synthetic: false,
          code: "not_found",
          message: "DataForSEO returned no product. Missing values were not invented.",
          missing: ["product"],
        };
      }
      return {
        ok: false,
        source: "dataforseo",
        synthetic: false,
        code: "upstream",
        message: "DataForSEO request failed.",
        missing: [],
      };
    }
  }
}

async function postLive(path: string, task: Record<string, unknown>): Promise<unknown> {
  const login = process.env.DATAFORSEO_LOGIN ?? "";
  const password = process.env.DATAFORSEO_PASSWORD ?? "";
  const auth = Buffer.from(`${login}:${password}`).toString("base64");
  const response = await fetch(`https://api.dataforseo.com${path}`, {
    method: "POST",
    headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" },
    body: JSON.stringify([task]),
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) throw new UpstreamStatus(response.status);
  return response.json();
}

function itemsOf(payload: unknown): Record<string, unknown>[] {
  if (!payload || typeof payload !== "object") return [];
  const tasks = (payload as { tasks?: unknown[] }).tasks;
  const task = Array.isArray(tasks) ? tasks[0] : null;
  if (!task || typeof task !== "object") return [];
  const results = (task as { result?: unknown[] }).result;
  const result = Array.isArray(results) ? results[0] : null;
  if (!result || typeof result !== "object") return [];
  const items = (result as { items?: unknown[] }).items;
  if (!Array.isArray(items)) return [];
  return items.filter((item): item is Record<string, unknown> => typeof item === "object" && item !== null);
}

function notConfigured(): ProviderFailure {
  return {
    ok: false,
    source: "dataforseo",
    synthetic: false,
    code: "not_configured",
    message: "DATAFORSEO_LOGIN and DATAFORSEO_PASSWORD are not set.",
    missing: ["credentials"],
  };
}

class UpstreamStatus extends Error {
  constructor(readonly status: number) {
    super(`Upstream status ${status}`);
  }
}

class NotFound extends Error {}
