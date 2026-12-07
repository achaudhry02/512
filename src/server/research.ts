import { randomUUID } from "node:crypto";
import { analyzeProduct, type Analysis } from "@/domain/analyze";
import { parseCatalogRecords, type CatalogImportRow } from "@/domain/catalog-rows";
import { planByTier, type PlanTier } from "@/domain/entitlements";
import { estimateMonthlySales } from "@/domain/sales";
import { matchUpcToAsins } from "@/domain/upc";
import { DEMO_CATALOG } from "@/demo/catalog";
import type { MemoryStore, Snapshot, UserRecord } from "@/data/memory";
import { advanceScan, type ScanJob } from "@/jobs/scan";
import { selectAmazonProvider } from "@/providers/registry";
import type { CatalogProduct } from "@/domain/types";

export interface ResearchContext {
  store: MemoryStore;
  user: UserRecord;
  /** Supabase sessions never receive the synthetic catalog. */
  allowDemo: boolean;
}

function monthKey(iso: string): string {
  return iso.slice(0, 7);
}

export function usageThisMonth(user: UserRecord, operation: string): number {
  const month = monthKey(new Date().toISOString());
  return user.usage.filter((event) => event.operation === operation && monthKey(event.createdAt) === month).length;
}

export function publicAnalysis(analysis: Analysis) {
  return {
    synthetic: analysis.product.synthetic,
    source: analysis.product.source,
    asin: analysis.product.asin,
    title: analysis.product.title,
    brand: analysis.product.brand,
    category: analysis.product.category,
    price: analysis.product.price,
    rating: analysis.product.rating,
    reviewCount: analysis.product.reviewCount,
    monthlySales: analysis.product.monthlySales,
    salesGrain: analysis.product.salesGrain,
    salesConfidence: analysis.product.salesConfidence,
    salesMethodology: analysis.product.salesMethodology,
    salesStatus: analysis.product.salesStatus,
    offerCount: analysis.sellers.offerCount,
    uniqueSellerCount: analysis.sellers.uniqueSellerCount,
    fbaSellerCount: analysis.sellers.fbaSellerCount,
    fbmSellerCount: analysis.sellers.fbmSellerCount,
    amazonRetailPresent: analysis.sellers.amazonRetailPresent,
    hazmat: analysis.product.hazmat,
    restricted: analysis.product.restricted,
    gated: analysis.product.gated,
    sizeTier: analysis.fees.sizeTier,
    feeSource: analysis.fees.source,
    feeModel: analysis.fees.modelVersion,
    feeLimitations: analysis.fees.limitations,
    netProfit: analysis.netProfitDollars,
    roi: analysis.roi,
    margin: analysis.margin,
    breakEvenCents: analysis.profit.breakEvenCents,
    profitComplete: analysis.profit.complete,
    profitMissing: analysis.profit.missing,
    stress: analysis.profit.stress,
    score: analysis.score.score,
    band: analysis.score.band,
    scoreComplete: analysis.score.complete,
    scoreMissing: analysis.score.missing,
    factors: analysis.score.factors,
    matches: analysis.matches,
    decision: analysis.decision,
    hunterReasons: analysis.hunterReasons,
    suppliers: analysis.product.suppliers.map((supplier) => ({
      ...supplier,
      untrustedNotes: supplier.untrustedNotes ? { untrusted: true, text: supplier.untrustedNotes } : null,
    })),
  };
}

export async function searchProducts(ctx: ResearchContext, query: string) {
  const selection = selectAmazonProvider(
    ctx.user.userId,
    ctx.user.settings.spendCapUsd,
    planByTier(ctx.user.tier).analysesPerMonth,
    ctx.allowDemo,
  );
  const result = await selection.active.searchProducts(query);
  ctx.store.recordUsage(ctx.user.userId, {
    provider: selection.active.meta.id,
    operation: "search",
    costUsd: result.ok ? result.costUsd : 0,
    cached: result.ok ? result.cached : false,
    synthetic: result.ok ? result.synthetic : false,
  });
  if (!result.ok) return { ok: false as const, error: result.message, synthetic: false, products: [] };
  return {
    ok: true as const,
    synthetic: result.synthetic,
    source: result.source,
    warning: result.warnings[0] ?? null,
    products: result.data.map((product) => publicAnalysis(analyzeProduct(product, ctx.user.settings))),
  };
}

export async function analyzeAsin(ctx: ResearchContext, asin: string, enrichOffers = false) {
  const plan = planByTier(ctx.user.tier);
  if (usageThisMonth(ctx.user, "analyze") >= plan.analysesPerMonth) {
    return { ok: false as const, status: 429, error: "Monthly analysis quota is exhausted." };
  }
  const selection = selectAmazonProvider(ctx.user.userId, ctx.user.settings.spendCapUsd, plan.analysesPerMonth, ctx.allowDemo);
  const loaded = enrichOffers ? await selection.active.getOffers(asin) : await selection.active.getProduct(asin);
  ctx.store.recordUsage(ctx.user.userId, {
    provider: selection.active.meta.id,
    operation: "analyze",
    costUsd: loaded.ok ? loaded.costUsd : 0,
    cached: loaded.ok ? loaded.cached : false,
    synthetic: loaded.ok ? loaded.synthetic : false,
  });
  if (!loaded.ok) return { ok: false as const, status: loaded.code === "not_found" ? 404 : 502, error: loaded.message };
  const analysis = analyzeProduct(loaded.data, ctx.user.settings, { feeSourceLive: false });
  const snapshot = ctx.store.addSnapshot(ctx.user.userId, {
    asin: loaded.data.asin,
    price: loaded.data.price,
    offerCount: analysis.sellers.offerCount,
    uniqueSellerCount: analysis.sellers.uniqueSellerCount,
    fbaSellerCount: analysis.sellers.fbaSellerCount,
    monthlySales: loaded.data.salesGrain === "listing" ? loaded.data.monthlySales : null,
    salesGrain: loaded.data.salesGrain,
    source: loaded.data.source,
    synthetic: loaded.data.synthetic,
  });
  return { ok: true as const, analysis: publicAnalysis(analysis), snapshot, provider: selection.reason };
}

export function catalogFor(ctx: ResearchContext): CatalogProduct[] {
  return ctx.allowDemo ? DEMO_CATALOG : [];
}

export function topOpportunities(ctx: ResearchContext) {
  if (!ctx.allowDemo) {
    return {
      synthetic: false,
      warning: "The demo catalog is hidden because this session is not demo mode. Live rankings are not invented.",
      products: [],
    };
  }
  const rows = DEMO_CATALOG.map((product) => publicAnalysis(analyzeProduct(product, ctx.user.settings)))
    .filter((row) => row.synthetic)
    .sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
  return {
    synthetic: true,
    warning: "Ranked from the synthetic demo catalog only.",
    products: rows,
  };
}

export function compareProducts(ctx: ResearchContext, asins: string[]) {
  const unique = [...new Set(asins.map((asin) => asin.toUpperCase()))].slice(0, 4);
  const products = unique.map((asin) => {
    const product = catalogFor(ctx).find((item) => item.asin === asin);
    if (!product) return { asin, found: false as const };
    return { asin, found: true as const, analysis: publicAnalysis(analyzeProduct(product, ctx.user.settings)) };
  });
  return { synthetic: ctx.allowDemo, products };
}

export function historyFor(ctx: ResearchContext, asin: string) {
  const snapshots = ctx.store.listSnapshots(ctx.user.userId, asin.toUpperCase());
  return {
    asin: asin.toUpperCase(),
    snapshots,
    note: "History contains only snapshots recorded after you analyzed or tracked this product. Earlier dates are unknown.",
  };
}

export function matchUpc(ctx: ResearchContext, upc: string) {
  const result = matchUpcToAsins(
    upc,
    catalogFor(ctx).map((product) => ({ asin: product.asin, upc: product.upc, title: product.title })),
  );
  ctx.store.recordUsage(ctx.user.userId, {
    provider: "demo",
    operation: "upc",
    costUsd: 0,
    cached: false,
    synthetic: true,
  });
  if (!result.valid) return { valid: false, asins: [], ambiguous: false, message: "UPC check digit is invalid. No ASIN was guessed." };
  if (result.asins.length === 0) return { valid: true, asins: [], ambiguous: false, message: "No catalog identifier matched. Unknown." };
  return { valid: true, asins: result.asins, ambiguous: result.ambiguous, message: result.ambiguous ? "More than one ASIN matched." : "Matched the demo catalog." };
}

export function salesPreview(input: {
  boughtPastMonth: number | null;
  bsr: number | null;
  category: string | null;
  grain: "listing" | "variation" | "parent" | "unknown";
}) {
  return estimateMonthlySales({
    ...input,
    calibration: [],
    synthetic: false,
    syntheticUnits: null,
  });
}

export function createScan(ctx: ResearchContext, rows: CatalogImportRow[]): { ok: true; job: ScanJob } | { ok: false; error: string } {
  const plan = planByTier(ctx.user.tier);
  const scans = ctx.store.listJobs(ctx.user.userId).filter((job) => monthKey(job.createdAt) === monthKey(new Date().toISOString()));
  if (scans.length >= plan.scansPerMonth) return { ok: false, error: "Monthly scan quota is exhausted." };
  const scannedRows = scans.reduce((sum, job) => sum + job.rows.length, 0);
  if (scannedRows + rows.length > plan.scanRowsPerMonth) return { ok: false, error: "This file exceeds the monthly row quota." };
  const job: ScanJob = {
    id: randomUUID(),
    userId: ctx.user.userId,
    status: "queued",
    rows,
    results: [],
    cursor: 0,
    attemptsOnCurrent: 0,
    maxAttempts: 3,
    spendUsd: 0,
    spendCapUsd: ctx.user.settings.spendCapUsd,
    rowCostUsd: 0,
    cancelRequested: false,
    error: null,
    nextAttemptAt: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
  ctx.store.saveJob(ctx.user.userId, job);
  return { ok: true, job };
}

export async function kickScan(ctx: ResearchContext, jobId: string): Promise<ScanJob | null> {
  const existing = ctx.store.getJob(ctx.user.userId, jobId);
  if (!existing) return null;
  const catalog = catalogFor(ctx);
  const updated = await advanceScan(existing, {
    now: () => Date.now(),
    maxRows: 25,
    handleRow: async (row) => {
      const byAsin = row.asin ? catalog.find((product) => product.asin === row.asin) : null;
      const upc = row.upc ? matchUpcToAsins(row.upc, catalog.map((product) => ({ asin: product.asin, upc: product.upc, title: product.title }))) : null;
      const product = byAsin ?? (upc && upc.asins.length === 1 ? catalog.find((item) => item.asin === upc.asins[0]) : null);
      if (!product) {
        return { index: existing.cursor, status: "unknown" as const, asin: null, message: "No confident ASIN match. Unknown.", synthetic: true };
      }
      const analysis = analyzeProduct(
        row.cost === null ? product : { ...product, wholesaleCost: row.cost },
        ctx.user.settings,
      );
      return {
        index: existing.cursor,
        status: "done" as const,
        asin: product.asin,
        message: analysis.decision.purchaseReady ? "Demo scenario meets the gates." : analysis.decision.blocks[0] ?? "Scored.",
        synthetic: true,
      };
    },
  });
  ctx.store.saveJob(ctx.user.userId, updated);
  return updated;
}

export function cancelScan(ctx: ResearchContext, jobId: string): ScanJob | null {
  const job = ctx.store.getJob(ctx.user.userId, jobId);
  if (!job) return null;
  job.cancelRequested = true;
  job.status = "cancelled";
  job.updatedAt = new Date().toISOString();
  ctx.store.saveJob(ctx.user.userId, job);
  return job;
}

export function resumeScan(ctx: ResearchContext, jobId: string): ScanJob | null {
  const job = ctx.store.getJob(ctx.user.userId, jobId);
  if (!job || job.status === "completed") return job;
  job.cancelRequested = false;
  job.status = "queued";
  job.error = null;
  job.nextAttemptAt = null;
  ctx.store.saveJob(ctx.user.userId, job);
  return job;
}

export function importRecords(records: unknown[]) {
  return parseCatalogRecords(records);
}

export function sessionPayload(user: UserRecord, mode: "demo" | "supabase") {
  const plan = planByTier(user.tier);
  const selection = selectAmazonProvider(user.userId, user.settings.spendCapUsd, plan.analysesPerMonth, mode === "demo");
  return {
    user: {
      userId: user.userId,
      email: user.email,
      displayName: user.displayName,
      role: user.role,
      mode,
    },
    settings: user.settings,
    tier: user.tier satisfies PlanTier,
    billingActive: user.billingActive,
    plan,
    usage: {
      analyses: usageThisMonth(user, "analyze"),
      searches: usageThisMonth(user, "search"),
    },
    provider: {
      id: selection.active.meta.id,
      label: selection.active.meta.label,
      synthetic: selection.active.meta.synthetic,
      reason: selection.reason,
      stubs: selection.stubs.map((provider) => ({ id: provider.meta.id, label: provider.meta.label, configured: provider.meta.configured })),
    },
  };
}

export function snapshotSeries(snapshots: Snapshot[], days: number) {
  const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
  return snapshots.filter((snapshot) => Date.parse(snapshot.capturedAt) >= cutoff);
}

export function loadProduct(asin: string, allowDemo: boolean): CatalogProduct | null {
  if (!allowDemo) return null;
  return DEMO_CATALOG.find((product) => product.asin === asin.toUpperCase()) ?? null;
}
