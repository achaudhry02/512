import { z } from "zod";
import { getStore } from "@/data/memory";
import { calculateProfit } from "@/domain/profit";
import { estimateFees } from "@/domain/fees";
import { toCents } from "@/domain/money";
import { getSession } from "@/lib/auth/session";
import {
  analyzeAsin,
  cancelScan,
  compareProducts,
  createScan,
  historyFor,
  importRecords,
  kickScan,
  matchUpc,
  resumeScan,
  salesPreview,
  searchProducts,
  sessionPayload,
  snapshotSeries,
  topOpportunities,
  type ResearchContext,
} from "@/server/research";

const settingsSchema = z.object({
  minPrice: z.number().min(0).max(500),
  maxPrice: z.number().min(0).max(500),
  minMonthlySales: z.number().int().min(0).max(100000),
  minFbaSellers: z.number().int().min(0).max(100),
  maxFbaSellers: z.number().int().min(0).max(100),
  minProfit: z.number().min(0).max(1000),
  minRoi: z.number().min(0).max(10),
  minMargin: z.number().min(0).max(1),
  preferEstablishedBrands: z.boolean(),
  preferSmallLight: z.boolean(),
  excludeAmazonRetail: z.boolean(),
  requireNonhazardous: z.boolean(),
  requireUsWholesale: z.boolean(),
  spendCapUsd: z.number().min(0).max(30),
});

const bodySchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("search"), query: z.string().max(200) }),
  z.object({ action: z.literal("analyze"), asin: z.string().regex(/^[A-Za-z0-9]{10}$/), enrich: z.boolean().optional() }),
  z.object({ action: z.literal("top") }),
  z.object({ action: z.literal("compare"), asins: z.array(z.string()).max(4) }),
  z.object({ action: z.literal("history"), asin: z.string().regex(/^[A-Za-z0-9]{10}$/), days: z.number().int().optional() }),
  z.object({ action: z.literal("save"), asin: z.string().regex(/^[A-Za-z0-9]{10}$/) }),
  z.object({ action: z.literal("saved") }),
  z.object({ action: z.literal("unsave"), id: z.string().min(1).max(80) }),
  z.object({ action: z.literal("track"), asin: z.string().regex(/^[A-Za-z0-9]{10}$/) }),
  z.object({ action: z.literal("tracked") }),
  z.object({
    action: z.literal("alert"),
    asin: z.string().regex(/^[A-Za-z0-9]{10}$/),
    alertType: z.enum(["price_below", "fba_sellers_above", "score_below"]),
    threshold: z.number(),
  }),
  z.object({ action: z.literal("alerts") }),
  z.object({ action: z.literal("scan"), rows: z.array(z.record(z.string(), z.unknown())).max(2000) }),
  z.object({ action: z.literal("scanStatus"), id: z.string().uuid() }),
  z.object({ action: z.literal("scanCancel"), id: z.string().uuid() }),
  z.object({ action: z.literal("scanResume"), id: z.string().uuid() }),
  z.object({ action: z.literal("jobs") }),
  z.object({ action: z.literal("settings") }),
  z.object({ action: z.literal("updateSettings"), settings: settingsSchema }),
  z.object({ action: z.literal("upc"), upc: z.string().min(8).max(20) }),
  z.object({
    action: z.literal("sales"),
    boughtPastMonth: z.number().nullable(),
    bsr: z.number().nullable(),
    category: z.string().nullable(),
    grain: z.enum(["listing", "variation", "parent", "unknown"]),
  }),
  z.object({ action: z.literal("admin") }),
  z.object({
    action: z.literal("profit"),
    price: z.number().nullable(),
    cost: z.number().nullable(),
    category: z.string().nullable(),
    weightOz: z.number().nullable(),
    lengthIn: z.number().nullable(),
    widthIn: z.number().nullable(),
    heightIn: z.number().nullable(),
    inbound: z.number().nullable(),
  }),
]);

function contextFor(session: NonNullable<Awaited<ReturnType<typeof getSession>>>): ResearchContext {
  const store = getStore();
  const user = store.ensureUser({
    userId: session.userId,
    email: session.email,
    displayName: session.displayName,
    role: session.role,
  });
  return { store, user, allowDemo: session.mode === "demo" };
}

export async function POST(request: Request) {
  const session = await getSession();
  if (!session) return Response.json({ error: "Unauthorized" }, { status: 401 });
  const json = await request.json().catch(() => null);
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) return Response.json({ error: "Request did not match a known action." }, { status: 400 });
  const ctx = contextFor(session);
  const body = parsed.data;

  if (body.action === "search") return Response.json(await searchProducts(ctx, body.query));
  if (body.action === "analyze") {
    const result = await analyzeAsin(ctx, body.asin.toUpperCase(), body.enrich === true);
    if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
    return Response.json(result);
  }
  if (body.action === "top") return Response.json(topOpportunities(ctx));
  if (body.action === "compare") return Response.json(compareProducts(ctx, body.asins));
  if (body.action === "history") {
    const history = historyFor(ctx, body.asin);
    const days = body.days ?? 30;
    return Response.json({ ...history, window: snapshotSeries(history.snapshots, days), days });
  }
  if (body.action === "save") {
    const found = topOpportunities(ctx).products.find((row) => row.asin === body.asin.toUpperCase());
    if (!found && !ctx.allowDemo) return Response.json({ error: "That product is unknown in this session." }, { status: 404 });
    const saved = ctx.store.saveProduct(ctx.user.userId, {
      asin: body.asin.toUpperCase(),
      title: found?.title ?? body.asin.toUpperCase(),
      note: null,
      synthetic: found?.synthetic ?? false,
    });
    return Response.json({ saved });
  }
  if (body.action === "saved") return Response.json({ saved: ctx.store.listSaved(ctx.user.userId) });
  if (body.action === "unsave") return Response.json({ removed: ctx.store.deleteSaved(ctx.user.userId, body.id) });
  if (body.action === "track") {
    const plan = sessionPayload(ctx.user, session.mode).plan;
    if (ctx.store.listTracked(ctx.user.userId).length >= plan.trackedProducts) {
      return Response.json({ error: "Tracked product limit reached for this tier." }, { status: 429 });
    }
    const tracked = ctx.store.trackProduct(ctx.user.userId, {
      asin: body.asin.toUpperCase(),
      title: body.asin.toUpperCase(),
      synthetic: ctx.allowDemo,
    });
    return Response.json({ tracked });
  }
  if (body.action === "tracked") return Response.json({ tracked: ctx.store.listTracked(ctx.user.userId) });
  if (body.action === "alert") {
    const plan = sessionPayload(ctx.user, session.mode).plan;
    if (ctx.store.listAlerts(ctx.user.userId).length >= plan.alerts) {
      return Response.json({ error: "Alert limit reached for this tier." }, { status: 429 });
    }
    return Response.json({
      alert: ctx.store.addAlert(ctx.user.userId, {
        asin: body.asin.toUpperCase(),
        alertType: body.alertType,
        threshold: body.threshold,
      }),
    });
  }
  if (body.action === "alerts") {
    return Response.json({
      alerts: ctx.store.listAlerts(ctx.user.userId),
      events: ctx.store.listAlertEvents(ctx.user.userId),
    });
  }
  if (body.action === "scan") {
    const imported = importRecords(body.rows);
    if (imported.rows.length === 0) return Response.json({ error: "No valid rows.", errors: imported.errors }, { status: 400 });
    const created = createScan(ctx, imported.rows);
    if (!created.ok) return Response.json({ error: created.error, errors: imported.errors }, { status: 429 });
    const advanced = await kickScan(ctx, created.job.id);
    return Response.json({ job: advanced, errors: imported.errors });
  }
  if (body.action === "scanStatus") {
    const job = await kickScan(ctx, body.id);
    if (!job) return Response.json({ error: "Unknown job." }, { status: 404 });
    return Response.json({ job });
  }
  if (body.action === "scanCancel") {
    const job = cancelScan(ctx, body.id);
    if (!job) return Response.json({ error: "Unknown job." }, { status: 404 });
    return Response.json({ job });
  }
  if (body.action === "scanResume") {
    const job = resumeScan(ctx, body.id);
    if (!job) return Response.json({ error: "Unknown job." }, { status: 404 });
    const advanced = await kickScan(ctx, job.id);
    return Response.json({ job: advanced });
  }
  if (body.action === "jobs") return Response.json({ jobs: ctx.store.listJobs(ctx.user.userId) });
  if (body.action === "settings") return Response.json({ settings: ctx.user.settings });
  if (body.action === "updateSettings") {
    if (body.settings.minPrice > body.settings.maxPrice) {
      return Response.json({ error: "Minimum price is above maximum price." }, { status: 400 });
    }
    return Response.json({ settings: ctx.store.updateSettings(ctx.user.userId, body.settings) });
  }
  if (body.action === "upc") return Response.json(matchUpc(ctx, body.upc));
  if (body.action === "sales") return Response.json(salesPreview(body));
  if (body.action === "admin") {
    if (ctx.user.role !== "admin") return Response.json({ error: "Admin only." }, { status: 403 });
    return Response.json({
      usage: ctx.store.listUsage(ctx.user.userId),
      audit: ctx.store.listAudit(ctx.user.userId),
      jobs: ctx.store.listJobs(ctx.user.userId),
    });
  }
  const fees = estimateFees({
    priceCents: body.price === null ? null : toCents(body.price),
    category: body.category,
    weightOz: body.weightOz,
    lengthIn: body.lengthIn,
    widthIn: body.widthIn,
    heightIn: body.heightIn,
    inboundCents: body.inbound === null ? null : toCents(body.inbound),
  });
  const profit = calculateProfit({
    priceCents: body.price === null ? null : toCents(body.price),
    costCents: body.cost === null ? null : toCents(body.cost),
    referralRate: fees.referralRate,
    fulfillmentCents: fees.fulfillmentCents,
    storageCents: fees.storageCents,
    closingCents: fees.closingCents,
    inboundCents: fees.inboundCents,
  });
  return Response.json({ fees, profit });
}
