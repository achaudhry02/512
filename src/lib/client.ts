export async function research<T>(body: unknown): Promise<T> {
  const response = await fetch("/api/research", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = (await response.json()) as T & { error?: string };
  if (!response.ok) throw new Error(json.error || "Request failed");
  return json;
}

export type ProductRow = {
  synthetic: boolean;
  source: string;
  asin: string;
  title: string;
  brand: string | null;
  category: string | null;
  price: number | null;
  monthlySales: number | null;
  salesGrain: string;
  salesConfidence: string;
  salesMethodology: string | null;
  offerCount: number | null;
  uniqueSellerCount: number | null;
  fbaSellerCount: number | null;
  amazonRetailPresent: boolean | null;
  netProfit: number | null;
  roi: number | null;
  margin: number | null;
  score: number | null;
  band: string | null;
  scoreComplete: boolean;
  decision: { purchaseReady: boolean; demoScenario: boolean; blocks: string[]; warnings: string[] };
  hunterReasons: string[];
  matches: Array<{ supplierName: string; matchClass: string; reasons: string[]; country: string | null; wholesaleCost: number | null }>;
  stress?: Array<{ dropPct: number; netCents: number | null; stillProfitable: boolean | null }>;
  breakEvenCents?: number | null;
  profitMissing?: string[];
  factors?: Array<{ id: string; weight: number; value: number | null; reason: string }>;
  suppliers?: unknown[];
};

export function money(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Unknown";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}

export function pct(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Unknown";
  return `${(value * 100).toFixed(1)}%`;
}

export function count(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Unknown";
  return new Intl.NumberFormat("en-US").format(value);
}

export function yesNo(value: boolean | null | undefined): string {
  if (value === null || value === undefined) return "Unknown";
  return value ? "Yes" : "No";
}
