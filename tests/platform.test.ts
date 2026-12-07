import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MemoryStore } from "../src/data/memory";
import { advanceScan, type ScanJob } from "../src/jobs/scan";
import { ProviderGovernor, withBackoff } from "../src/providers/governor";
import { isPrivateAddress, assertSafeImportUrl } from "../src/server/ssrf";
import { billingStatus } from "../src/billing/stripe";

const sql = readFileSync(new URL("../supabase/migrations/20261207000000_init.sql", import.meta.url), "utf8");

describe("migration", () => {
  const tables = [...sql.matchAll(/create table public\.(\w+)/g)].map((match) => match[1]!);

  it("covers the required tables and enables RLS on each", () => {
    expect(tables).toEqual(expect.arrayContaining([
      "users",
      "user_settings",
      "products",
      "product_identifiers",
      "product_variations",
      "product_snapshots",
      "amazon_offers",
      "sellers",
      "suppliers",
      "supplier_products",
      "supplier_verifications",
      "supplier_product_matches",
      "fee_estimates",
      "sales_estimates",
      "profitability_calculations",
      "opportunity_scores",
      "saved_products",
      "tracked_products",
      "catalog_uploads",
      "catalog_scan_jobs",
      "catalog_scan_results",
      "research_jobs",
      "alerts",
      "api_usage",
      "subscriptions",
      "audit_logs",
    ]));
    for (const table of tables) {
      expect(sql).toContain(`alter table public.${table} enable row level security`);
      expect(sql).toContain(`alter table public.${table} force row level security`);
    }
    expect(sql).not.toContain("auth.role()");
    expect(sql).not.toContain("raw_user_meta_data");
    expect(sql).toContain("(select auth.uid())");
  });
});

describe("user isolation", () => {
  it("does not return another user's saved products", () => {
    const store = new MemoryStore();
    store.ensureUser({ userId: "a", email: "a@example.com", displayName: "A", role: "user" });
    store.ensureUser({ userId: "b", email: "b@example.com", displayName: "B", role: "user" });
    store.saveProduct("a", { asin: "B0DEMO0001", title: "Secret", note: null, synthetic: true });
    expect(store.listSaved("b")).toEqual([]);
    expect(store.listSaved("a")).toHaveLength(1);
  });
});

describe("scan queue", () => {
  it("retries a failed row, then completes", async () => {
    let calls = 0;
    const job: ScanJob = {
      id: "job",
      userId: "demo-researcher",
      status: "queued",
      rows: [{ upc: null, asin: "B0DEMO0001", brand: null, title: null, cost: null, pack: null, sku: null }],
      results: [],
      cursor: 0,
      attemptsOnCurrent: 0,
      maxAttempts: 3,
      spendUsd: 0,
      spendCapUsd: 1,
      rowCostUsd: 0,
      cancelRequested: false,
      error: null,
      nextAttemptAt: null,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    };
    let now = 0;
    await advanceScan(job, {
      now: () => now,
      handleRow: async () => {
        calls += 1;
        if (calls === 1) throw new Error("temporary");
        return { index: 0, status: "done", asin: "B0DEMO0001", message: "ok", synthetic: true };
      },
    });
    expect(job.cursor).toBe(0);
    expect(job.attemptsOnCurrent).toBe(1);
    now = 10_000;
    await advanceScan(job, {
      now: () => now,
      handleRow: async () => {
        calls += 1;
        return { index: 0, status: "done", asin: "B0DEMO0001", message: "ok", synthetic: true };
      },
    });
    expect(job.status).toBe("completed");
    expect(job.results[0]?.status).toBe("done");
  });

  it("pauses at the spend cap and resumes after the cap is raised", async () => {
    const job: ScanJob = {
      id: "cap",
      userId: "demo-researcher",
      status: "queued",
      rows: [
        { upc: null, asin: "1", brand: null, title: null, cost: null, pack: null, sku: null },
        { upc: null, asin: "2", brand: null, title: null, cost: null, pack: null, sku: null },
      ],
      results: [],
      cursor: 0,
      attemptsOnCurrent: 0,
      maxAttempts: 2,
      spendUsd: 0,
      spendCapUsd: 0.01,
      rowCostUsd: 0.01,
      cancelRequested: false,
      error: null,
      nextAttemptAt: null,
      createdAt: new Date(0).toISOString(),
      updatedAt: new Date(0).toISOString(),
    };
    await advanceScan(job, {
      now: () => 0,
      handleRow: async (_row, index) => ({ index, status: "done", asin: null, message: "ok", synthetic: true }),
    });
    expect(job.status).toBe("paused");
    expect(job.cursor).toBe(1);
    job.spendCapUsd = 1;
    job.status = "queued";
    await advanceScan(job, {
      now: () => 0,
      handleRow: async (_row, index) => ({ index, status: "done", asin: null, message: "ok", synthetic: true }),
    });
    expect(job.status).toBe("completed");
  });
});

describe("provider governor", () => {
  it("dedupes in-flight calls, caches the result, and enforces the spend cap", async () => {
    let calls = 0;
    const governor = new ProviderGovernor(
      { rpm: 10, monthlyQuota: 10, spendCapUsd: 0.005, cacheTtlMs: 1000 },
      { callsThisMonth: 0, spendUsd: 0 },
      () => 1_000,
    );
    const first = governor.run("k", 0.005, async () => {
      calls += 1;
      await new Promise((resolve) => setTimeout(resolve, 20));
      return "live";
    });
    const second = governor.run("k", 0.005, async () => {
      calls += 1;
      return "other";
    });
    const [a, b] = await Promise.all([first, second]);
    expect(calls).toBe(1);
    expect(a.value).toBe("live");
    expect(b.cached).toBe(true);
    expect(b.costUsd).toBe(0);
    const cached = await governor.run("k", 0.005, async () => "fresh");
    expect(cached.cached).toBe(true);
    await expect(governor.run("other", 0.005, async () => "nope")).rejects.toThrow(/spend cap/i);
  });

  it("backs off and then succeeds", async () => {
    let tries = 0;
    const sleeps: number[] = [];
    const value = await withBackoff(
      async () => {
        tries += 1;
        if (tries < 3) throw new Error("retry");
        return "ok";
      },
      { retries: 3, sleep: async (ms) => { sleeps.push(ms); } },
    );
    expect(value).toBe("ok");
    expect(sleeps).toEqual([250, 500]);
  });
});

describe("ssrf and billing", () => {
  it("blocks private addresses, Amazon pages, and non-https URLs", async () => {
    expect(isPrivateAddress("127.0.0.1")).toBe(true);
    expect(isPrivateAddress("10.1.2.3")).toBe(true);
    expect(isPrivateAddress("169.254.169.254")).toBe(true);
    expect(isPrivateAddress("8.8.8.8")).toBe(false);
    await expect(assertSafeImportUrl("http://example.com/file.csv")).rejects.toThrow(/https/i);
    await expect(assertSafeImportUrl("https://localhost/file.csv")).rejects.toThrow(/not allowed/i);
    await expect(assertSafeImportUrl("https://www.amazon.com/dp/B0DEMO0001")).rejects.toThrow(/Amazon/i);
  });

  it("keeps billing inactive by default", () => {
    expect(billingStatus().active).toBe(false);
  });
});
