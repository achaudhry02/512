"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { estimateFees } from "@/domain/fees";
import { formatUsd, toCents } from "@/domain/money";
import { calculateProfit } from "@/domain/profit";
import { count, money, pct, research, yesNo, type ProductRow } from "@/lib/client";
import { Results } from "./results";
import { Badge, Button, Card, Field, TextInput, Unknown } from "./ui";

function useRows() {
  const [rows, setRows] = useState<ProductRow[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    research<{ products: ProductRow[]; warning: string | null }>({ action: "top" })
      .then((json) => {
        setRows(json.products);
        setWarning(json.warning);
      })
      .catch((reason: Error) => setError(reason.message));
  }, []);
  return { rows, warning, error };
}

function actions(router: ReturnType<typeof useRouter>) {
  return {
    onAnalyze: (asin: string) => router.push(`/analyzer?asin=${asin}`),
    onSave: (asin: string) => void research({ action: "save", asin }),
    onTrack: (asin: string) => void research({ action: "track", asin }),
    onCompare: (asin: string) => router.push(`/compare?asin=${asin}`),
  };
}

export function DashboardScreen() {
  const router = useRouter();
  const { rows, warning, error } = useRows();
  const ready = rows.filter((row) => row.decision.demoScenario).length;
  return (
    <div className="flex flex-col gap-5">
      <header>
        <h1 className="text-3xl font-semibold tracking-tight">Dashboard</h1>
        <p className="mt-2 max-w-3xl text-muted">Wholesale research for Amazon FBA. SourceScout never places purchase orders.</p>
      </header>
      {warning ? <Banner>{warning}</Banner> : null}
      {error ? <p className="text-danger">{error}</p> : null}
      <div className="grid gap-3 sm:grid-cols-3">
        <Card><p className="text-sm text-muted">Demo products</p><p className="text-3xl font-semibold">{rows.length}</p></Card>
        <Card><p className="text-sm text-muted">Demo scenarios past the gates</p><p className="text-3xl font-semibold">{ready}</p></Card>
        <Card><p className="text-sm text-muted">Incomplete scores</p><p className="text-3xl font-semibold">{rows.filter((row) => row.score === null).length}</p></Card>
      </div>
      <Card>
        <h2 className="mb-3 text-lg font-semibold">Product cards</h2>
        <div className="grid gap-3 lg:grid-cols-3">
          {rows.slice(0, 3).map((row) => (
            <article key={row.asin} className="rounded-2xl border border-line p-4">
              {row.synthetic ? <Badge tone="demo">DEMO</Badge> : null}
              <h3 className="mt-2 font-medium">{row.title}</h3>
              <p className="text-sm text-muted">{row.asin}</p>
              <p className="mt-3 text-sm">Score {row.score === null ? "Incomplete" : row.score} · Profit <Unknown value={money(row.netProfit)} /></p>
            </article>
          ))}
        </div>
      </Card>
      <Card>
        <Results rows={rows} {...actions(router)} />
      </Card>
    </div>
  );
}

export function HunterScreen() {
  const router = useRouter();
  const { rows, warning } = useRows();
  const [strict, setStrict] = useState(true);
  const visible = rows.filter((row) => (strict ? row.hunterReasons.length === 0 : true));
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Product Hunter</h1>
      {warning ? <Banner>{warning}</Banner> : null}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={strict} onChange={(event) => setStrict(event.target.checked)} />
        Hide products that miss the default filters
      </label>
      <Card><Results rows={visible} {...actions(router)} /></Card>
    </div>
  );
}

export function AnalyzerScreen({ initialAsin }: { initialAsin?: string }) {
  const [asin, setAsin] = useState(initialAsin ?? "B0DEMO0001");
  const [row, setRow] = useState<ProductRow | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function run(event?: React.FormEvent) {
    event?.preventDefault();
    setError(null);
    try {
      const json = await research<{ analysis: ProductRow }>({ action: "analyze", asin: asin.toUpperCase() });
      setRow(json.analysis);
    } catch (reason) {
      setRow(null);
      setError(reason instanceof Error ? reason.message : "Unknown");
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">ASIN Analyzer</h1>
      <form onSubmit={run} className="flex flex-wrap gap-2">
        <TextInput aria-label="ASIN" value={asin} onChange={(event) => setAsin(event.target.value)} className="w-48" />
        <Button type="submit" data-testid="analyze">Analyze</Button>
      </form>
      {error ? <p data-testid="analyze-error">{error}</p> : null}
      {row ? (
        <Card>
          {row.synthetic ? <Badge tone="demo">DEMO</Badge> : null}
          <h2 className="mt-2 text-xl font-semibold">{row.title}</h2>
          <p className="text-sm text-muted" data-testid="score">
            Score {row.score === null ? "Incomplete" : `${row.score} ${row.band}`} · {row.decision.demoScenario ? "Demo scenario only" : "Not purchase-ready"}
          </p>
          <div className="mt-4 grid gap-2 text-sm sm:grid-cols-3">
            <p>Price <Unknown value={money(row.price)} /></p>
            <p>Offers <Unknown value={count(row.offerCount)} /></p>
            <p>Unique sellers <Unknown value={count(row.uniqueSellerCount)} /></p>
            <p>FBA sellers <Unknown value={count(row.fbaSellerCount)} /></p>
            <p>Sales ({row.salesGrain}) <Unknown value={count(row.monthlySales)} /></p>
            <p>Amazon Retail <Unknown value={yesNo(row.amazonRetailPresent)} /></p>
            <p>Net profit <Unknown value={money(row.netProfit)} /></p>
            <p>ROI <Unknown value={pct(row.roi)} /></p>
            <p>Margin <Unknown value={pct(row.margin)} /></p>
          </div>
          <p className="mt-3 text-sm text-muted">{row.salesMethodology}</p>
          <h3 className="mt-4 font-medium">Blocks</h3>
          <ul className="list-disc pl-5 text-sm">{row.decision.blocks.length ? row.decision.blocks.map((block) => <li key={block}>{block}</li>) : <li>None inside this demo scenario.</li>}</ul>
          <h3 className="mt-4 font-medium">Warnings</h3>
          <ul className="list-disc pl-5 text-sm">{row.decision.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>
          <h3 className="mt-4 font-medium">Supplier matches</h3>
          <ul className="text-sm">
            {row.matches.map((match) => (
              <li key={match.supplierName}>{match.supplierName}: {match.matchClass}. {match.reasons[0]}</li>
            ))}
          </ul>
          <h3 className="mt-4 font-medium">Price-drop stress</h3>
          <ul className="text-sm">
            {(row.stress ?? []).map((point) => (
              <li key={point.dropPct}>{point.dropPct}%: net {point.netCents === null ? "Unknown" : formatUsd(point.netCents)} · {point.stillProfitable === null ? "Unknown" : point.stillProfitable ? "still positive" : "not positive"}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

export function SuppliersScreen() {
  const { rows } = useRows();
  const [asin, setAsin] = useState("B0DEMO0001");
  const row = rows.find((item) => item.asin === asin);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Wholesale Supplier Finder</h1>
      <TextInput aria-label="ASIN" value={asin} onChange={(event) => setAsin(event.target.value.toUpperCase())} className="w-48" />
      <div className="grid gap-3">
        {(row?.matches ?? []).map((match) => (
          <Card key={match.supplierName}>
            <div className="flex items-center gap-2">
              <Badge tone={match.matchClass === "exact" ? "ok" : match.matchClass === "rejected" ? "bad" : "warn"}>{match.matchClass}</Badge>
              <h2 className="font-medium">{match.supplierName}</h2>
            </div>
            <p className="mt-2 text-sm">Wholesale cost <Unknown value={money(match.wholesaleCost)} /> · Country {match.country ?? "Unknown"}</p>
            <ul className="mt-2 list-disc pl-5 text-sm text-muted">{match.reasons.map((reason) => <li key={reason}>{reason}</li>)}</ul>
          </Card>
        ))}
        {row && row.matches.length === 0 ? <p>No supplier rows. Match is unknown.</p> : null}
      </div>
    </div>
  );
}

export function ScannerScreen() {
  const [job, setJob] = useState<{ id: string; status: string; cursor: number; rows: unknown[]; results: Array<{ status: string; asin: string | null; message: string }> } | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function upload(file: File) {
    const body = new FormData();
    body.set("file", file);
    const response = await fetch("/api/import", { method: "POST", body });
    const json = await response.json();
    if (!response.ok) setError(json.error || "Import failed");
    else setJob(json.job);
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Bulk Catalog Scanner</h1>
      <p className="text-muted">CSV or XLSX, 2 MB max. Formula text is treated as data. Jobs can be cancelled and resumed.</p>
      <input
        aria-label="Catalog file"
        type="file"
        accept=".csv,.xlsx"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      {error ? <p className="text-danger">{error}</p> : null}
      {job ? (
        <Card>
          <p>Status {job.status}. Progress {job.cursor}/{job.rows.length}.</p>
          <div className="mt-3 flex gap-2">
            <Button variant="ghost" onClick={async () => setJob((await research<{ job: typeof job }>({ action: "scanCancel", id: job.id })).job)}>Cancel</Button>
            <Button variant="ghost" onClick={async () => setJob((await research<{ job: typeof job }>({ action: "scanResume", id: job.id })).job)}>Resume</Button>
          </div>
          <ul className="mt-3 text-sm">
            {job.results.map((result, index) => (
              <li key={`${result.asin}-${index}`}>{result.asin ?? "Unknown"} · {result.status} · {result.message}</li>
            ))}
          </ul>
        </Card>
      ) : null}
    </div>
  );
}

export function CompareScreen() {
  const { rows, warning } = useRows();
  const [picked, setPicked] = useState<string[]>(["B0DEMO0001", "B0DEMO0004"]);
  const selected = rows.filter((row) => picked.includes(row.asin));
  function exportCsv() {
    const header = ["asin", "title", "price", "sales", "offers", "uniqueSellers", "fbaSellers", "profit", "roi", "margin", "score"];
    const lines = selected.map((row) => [row.asin, row.title, row.price ?? "", row.monthlySales ?? "", row.offerCount ?? "", row.uniqueSellerCount ?? "", row.fbaSellerCount ?? "", row.netProfit ?? "", row.roi ?? "", row.margin ?? "", row.score ?? ""].join(","));
    const blob = new Blob([[header.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "sourcescout-comparison.csv";
    link.click();
    URL.revokeObjectURL(url);
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Product Comparison</h1>
      {warning ? <Banner>{warning}</Banner> : null}
      <div className="flex flex-wrap gap-3 text-sm">
        {rows.map((row) => (
          <label key={row.asin} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={picked.includes(row.asin)}
              onChange={(event) => {
                setPicked((current) => {
                  if (event.target.checked) return [...current, row.asin].slice(0, 4);
                  return current.filter((asin) => asin !== row.asin);
                });
              }}
            />
            {row.asin}
          </label>
        ))}
      </div>
      <Button variant="ghost" onClick={exportCsv}>Export CSV</Button>
      <Card><Results rows={selected} /></Card>
    </div>
  );
}

export function ProfitScreen() {
  const [price, setPrice] = useState("24.99");
  const [cost, setCost] = useState("8.00");
  const [category, setCategory] = useState("Home & Kitchen");
  const [weight, setWeight] = useState("20");
  const [length, setLength] = useState("10");
  const [width, setWidth] = useState("6");
  const [height, setHeight] = useState("4");
  const [inbound, setInbound] = useState("0.50");
  const result = useMemo(() => {
    const num = (value: string) => (value.trim() === "" ? null : Number(value));
    const fees = estimateFees({
      priceCents: num(price) === null ? null : toCents(num(price) as number),
      category,
      weightOz: num(weight),
      lengthIn: num(length),
      widthIn: num(width),
      heightIn: num(height),
      inboundCents: num(inbound) === null ? null : toCents(num(inbound) as number),
    });
    const profit = calculateProfit({
      priceCents: num(price) === null ? null : toCents(num(price) as number),
      costCents: num(cost) === null ? null : toCents(num(cost) as number),
      referralRate: fees.referralRate,
      fulfillmentCents: fees.fulfillmentCents,
      storageCents: fees.storageCents,
      closingCents: fees.closingCents,
      inboundCents: fees.inboundCents,
    });
    return { fees, profit };
  }, [price, cost, category, weight, length, width, height, inbound]);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Profit Calculator</h1>
      <p className="max-w-2xl text-sm text-muted">Fees use the modeled US schedule ({result.fees.modelVersion}). Blank inputs stay unknown. This does not call Amazon.</p>
      <div className="grid gap-3 sm:grid-cols-4">
        <Field label="Price"><TextInput value={price} onChange={(event) => setPrice(event.target.value)} data-testid="profit-price" /></Field>
        <Field label="Wholesale cost"><TextInput value={cost} onChange={(event) => setCost(event.target.value)} /></Field>
        <Field label="Category"><TextInput value={category} onChange={(event) => setCategory(event.target.value)} /></Field>
        <Field label="Inbound / unit"><TextInput value={inbound} onChange={(event) => setInbound(event.target.value)} /></Field>
        <Field label="Weight oz"><TextInput value={weight} onChange={(event) => setWeight(event.target.value)} /></Field>
        <Field label="Length in"><TextInput value={length} onChange={(event) => setLength(event.target.value)} /></Field>
        <Field label="Width in"><TextInput value={width} onChange={(event) => setWidth(event.target.value)} /></Field>
        <Field label="Height in"><TextInput value={height} onChange={(event) => setHeight(event.target.value)} /></Field>
      </div>
      <Card>
        <p data-testid="profit-net">Net profit {result.profit.netCents === null ? "Unknown" : formatUsd(result.profit.netCents)}</p>
        <p>ROI {result.profit.roi === null ? "Unknown" : pct(result.profit.roi)}</p>
        <p>Margin {result.profit.margin === null ? "Unknown" : pct(result.profit.margin)}</p>
        <p>Break-even {result.profit.breakEvenCents === null ? "Unknown" : formatUsd(result.profit.breakEvenCents)}</p>
        <ul className="mt-3 text-sm">
          {result.profit.stress.map((point) => (
            <li key={point.dropPct}>{point.dropPct}% drop: {point.netCents === null ? "Unknown" : formatUsd(point.netCents)}</li>
          ))}
        </ul>
        {result.profit.missing.length ? <p className="mt-2 text-sm text-muted">Missing: {result.profit.missing.join(", ")}</p> : null}
      </Card>
    </div>
  );
}

const ILLUSTRATION = [
  { label: "Sample A", price: 22 },
  { label: "Sample B", price: 24 },
  { label: "Sample C", price: 23 },
];

export function HistoryScreen() {
  const [asin, setAsin] = useState("B0DEMO0001");
  const [days, setDays] = useState(30);
  const [points, setPoints] = useState<Array<{ capturedAt: string; price: number | null; fbaSellerCount: number | null }>>([]);
  const [note, setNote] = useState("");
  async function load(nextDays = days) {
    const json = await research<{ note: string; window: typeof points }>({ action: "history", asin, days: nextDays });
    setNote(json.note);
    setPoints(json.window);
  }
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Historical Analytics</h1>
      <div className="flex flex-wrap gap-2">
        <TextInput aria-label="ASIN" value={asin} onChange={(event) => setAsin(event.target.value.toUpperCase())} />
        <Button onClick={() => void load()}>Load snapshots</Button>
        {[7, 30, 90, 180, 365].map((window) => (
          <Button key={window} variant="ghost" onClick={() => { setDays(window); void load(window); }}>{window}d</Button>
        ))}
      </div>
      <p className="text-sm text-muted">{note}</p>
      <Card>
        <h2 className="mb-2 font-medium">Recorded snapshots</h2>
        {points.length === 0 ? <p data-testid="history-empty">No snapshots in this window. SourceScout does not invent pre-tracking history.</p> : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={points.map((point) => ({ ...point, label: point.capturedAt.slice(0, 16) }))}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" hide />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="price" stroke="#0f5c4c" connectNulls={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
      <Card>
        <h2 className="mb-2 font-medium">Illustration only</h2>
        <p className="mb-2 text-sm text-muted">These points show the chart shape. They are not this product&apos;s history.</p>
        <div className="h-40">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={ILLUSTRATION}>
              <XAxis dataKey="label" />
              <YAxis />
              <Line dataKey="price" stroke="#a15c07" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  );
}

export function SavedScreen() {
  const [saved, setSaved] = useState<Array<{ id: string; asin: string; title: string; synthetic: boolean }>>([]);
  useEffect(() => {
    void research<{ saved: typeof saved }>({ action: "saved" }).then((json) => setSaved(json.saved));
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold">Saved Opportunities</h1>
      {saved.length === 0 ? <p>No saved products yet.</p> : saved.map((item) => (
        <Card key={item.id}>
          <div className="flex items-center justify-between gap-3">
            <div>
              {item.synthetic ? <Badge tone="demo">DEMO</Badge> : null}
              <h2 className="font-medium">{item.title}</h2>
              <p className="text-sm text-muted">{item.asin}</p>
            </div>
            <Button variant="ghost" onClick={async () => {
              await research({ action: "unsave", id: item.id });
              setSaved((current) => current.filter((row) => row.id !== item.id));
            }}>Remove</Button>
          </div>
        </Card>
      ))}
    </div>
  );
}

export function MonitoringScreen() {
  const [tracked, setTracked] = useState<Array<{ asin: string; title: string }>>([]);
  const [events, setEvents] = useState<Array<{ id: string; message: string }>>([]);
  useEffect(() => {
    void research<{ tracked: typeof tracked }>({ action: "tracked" }).then((json) => setTracked(json.tracked));
    void research<{ events: typeof events }>({ action: "alerts" }).then((json) => setEvents(json.events));
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Product Monitoring</h1>
      <p className="text-sm text-muted">Alerts are in-app only. Nothing is purchased automatically.</p>
      <Card>
        {tracked.length === 0 ? <p>No tracked products.</p> : tracked.map((item) => <p key={item.asin}>{item.asin}</p>)}
        <Button className="mt-3" onClick={async () => {
          await research({ action: "track", asin: "B0DEMO0001" });
          await research({ action: "alert", asin: "B0DEMO0001", alertType: "price_below", threshold: 30 });
          const json = await research<{ tracked: typeof tracked }>({ action: "tracked" });
          setTracked(json.tracked);
        }}>Track the demo kettle and alert under $30</Button>
      </Card>
      <Card>
        <h2 className="font-medium">Alert events</h2>
        {events.length === 0 ? <p className="text-sm text-muted">No events yet.</p> : events.map((event) => <p key={event.id}>{event.message}</p>)}
      </Card>
    </div>
  );
}

export function DirectoryScreen() {
  const { rows } = useRows();
  const suppliers = rows.flatMap((row) => row.matches.map((match) => ({ ...match, asin: row.asin })));
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-3xl font-semibold">Supplier Directory</h1>
      <Banner>Verification fields that were not supplied stay unknown. DEMO suppliers are synthetic.</Banner>
      {suppliers.map((supplier) => (
        <Card key={`${supplier.asin}-${supplier.supplierName}`}>
          <h2 className="font-medium">{supplier.supplierName}</h2>
          <p className="text-sm">Match {supplier.matchClass} for {supplier.asin}</p>
          <p className="text-sm text-muted">Authorized distributor Unknown · Years in business shown on the product record when present · Country {supplier.country ?? "Unknown"}</p>
        </Card>
      ))}
    </div>
  );
}

export function SettingsScreen() {
  const [status, setStatus] = useState<string>("");
  const [session, setSession] = useState<string>("");
  useEffect(() => {
    void fetch("/api/session").then((response) => response.json()).then((json) => {
      setSession(`${json.session?.provider?.label ?? "Unknown"}. ${json.session?.provider?.reason ?? ""}`);
    });
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Settings and API Management</h1>
      <Card>
        <p>{session}</p>
        <p className="mt-2 text-sm text-muted">API secrets stay in server environment variables. This screen never stores or displays key values.</p>
        <p className="mt-2 text-sm">Spend cap ceiling is $30 per month.</p>
      </Card>
      <Button onClick={async () => {
        await research({
          action: "updateSettings",
          settings: {
            minPrice: 12, maxPrice: 60, minMonthlySales: 300, minFbaSellers: 2, maxFbaSellers: 8,
            minProfit: 3, minRoi: 0.35, minMargin: 0.2, preferEstablishedBrands: true, preferSmallLight: true,
            excludeAmazonRetail: true, requireNonhazardous: true, requireUsWholesale: true, spendCapUsd: 25,
          },
        });
        setStatus("Defaults restored.");
      }}>Restore recommended defaults</Button>
      {status ? <p>{status}</p> : null}
    </div>
  );
}

export function BillingScreen() {
  const [message, setMessage] = useState("Billing is inactive until BILLING_ENABLED=true and Stripe keys are set.");
  const [plans, setPlans] = useState<Array<{ tier: string; name: string; priceCents: number; analysesPerMonth: number }>>([]);
  useEffect(() => {
    void fetch("/api/session").then((response) => response.json()).then((json) => {
      setPlans(json.plans ?? []);
      if (json.billing?.reason) setMessage(json.billing.reason);
    });
  }, []);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Subscription Management</h1>
      <Banner>{message}</Banner>
      <div className="grid gap-3 md:grid-cols-4">
        {plans.map((plan) => (
          <Card key={plan.tier}>
            <h2 className="font-semibold">{plan.name}</h2>
            <p className="text-2xl">{plan.priceCents === 0 ? "$0" : `$${(plan.priceCents / 100).toFixed(2)}`}</p>
            <p className="text-sm text-muted">{plan.analysesPerMonth} analyses / month</p>
            {plan.tier !== "free" ? (
              <Button className="mt-3" variant="ghost" onClick={async () => {
                const response = await fetch("/api/billing/checkout", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tier: plan.tier }) });
                const json = await response.json();
                setMessage(json.error || "Checkout created.");
              }}>Checkout</Button>
            ) : null}
          </Card>
        ))}
      </div>
    </div>
  );
}

export function AdminScreen() {
  const [usage, setUsage] = useState<Array<{ id: string; userId: string; operation: string; provider: string; costUsd: number }>>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    research<{ usage: typeof usage }>({ action: "admin" })
      .then((json) => setUsage(json.usage))
      .catch((reason: Error) => setError(reason.message));
  }, []);
  const spend = usage.reduce((sum, event) => sum + event.costUsd, 0);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-3xl font-semibold">Admin Dashboard</h1>
      {error ? <p>{error}</p> : null}
      <Card>
        <p>Recorded calls {usage.length}</p>
        <p>Recorded spend {money(spend)}</p>
      </Card>
      <ul className="text-sm">
        {usage.slice(-20).map((event) => (
          <li key={event.id}>{event.userId} · {event.provider} · {event.operation}</li>
        ))}
      </ul>
    </div>
  );
}

function Banner({ children }: { children: React.ReactNode }) {
  return <div className="rounded-2xl border border-line bg-[#f8efd8] px-4 py-3 text-sm text-[#5c4314] dark:bg-[#2c2618] dark:text-[#f0d7a4]">{children}</div>;
}
