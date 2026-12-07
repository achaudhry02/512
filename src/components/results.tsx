"use client";

import { count, money, pct, type ProductRow } from "@/lib/client";
import { Badge, Button, Unknown } from "./ui";

export function Results({
  rows,
  onAnalyze,
  onSave,
  onTrack,
  onCompare,
}: {
  rows: ProductRow[];
  onAnalyze?: (asin: string) => void;
  onSave?: (asin: string) => void;
  onTrack?: (asin: string) => void;
  onCompare?: (asin: string) => void;
}) {
  if (rows.length === 0) return <p className="text-muted">No rows. Unknown results are not filled in.</p>;
  return (
    <div className="flex flex-col gap-4">
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[1100px] border-collapse text-left text-sm">
          <thead className="text-muted">
            <tr>
              {["Product", "Price", "Sales", "Offers", "Sellers", "FBA", "Profit", "ROI", "Margin", "Score", "Match", "Ready", ""].map((heading) => (
                <th key={heading} className="border-b border-line px-2 py-2 font-medium">
                  {heading}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.asin} className="align-top">
                <td className="border-b border-line px-2 py-3">
                  <div className="font-medium">{row.title}</div>
                  <div className="text-muted">{row.asin}</div>
                  {row.synthetic ? <Badge tone="demo">DEMO</Badge> : null}
                </td>
                <td className="border-b border-line px-2 py-3"><Unknown value={money(row.price)} /></td>
                <td className="border-b border-line px-2 py-3">
                  <Unknown value={count(row.monthlySales)} />
                  <div className="text-xs text-muted">{row.salesGrain}</div>
                </td>
                <td className="border-b border-line px-2 py-3"><Unknown value={count(row.offerCount)} /></td>
                <td className="border-b border-line px-2 py-3"><Unknown value={count(row.uniqueSellerCount)} /></td>
                <td className="border-b border-line px-2 py-3"><Unknown value={count(row.fbaSellerCount)} /></td>
                <td className="border-b border-line px-2 py-3"><Unknown value={money(row.netProfit)} /></td>
                <td className="border-b border-line px-2 py-3"><Unknown value={pct(row.roi)} /></td>
                <td className="border-b border-line px-2 py-3"><Unknown value={pct(row.margin)} /></td>
                <td className="border-b border-line px-2 py-3">{row.score === null ? "Incomplete" : row.score}</td>
                <td className="border-b border-line px-2 py-3">{row.matches[0]?.matchClass ?? "Unknown"}</td>
                <td className="border-b border-line px-2 py-3">{row.decision.demoScenario ? "Demo scenario" : row.decision.purchaseReady ? "Ready" : "Blocked"}</td>
                <td className="border-b border-line px-2 py-3">
                  <div className="flex flex-wrap gap-1">
                    {onAnalyze ? <Button variant="ghost" onClick={() => onAnalyze(row.asin)}>Analyze</Button> : null}
                    {onSave ? <Button variant="ghost" onClick={() => onSave(row.asin)}>Save</Button> : null}
                    {onTrack ? <Button variant="ghost" onClick={() => onTrack(row.asin)}>Track</Button> : null}
                    {onCompare ? <Button variant="ghost" onClick={() => onCompare(row.asin)}>Compare</Button> : null}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid gap-3 md:hidden">
        {rows.map((row) => (
          <article key={row.asin} className="rounded-3xl border border-line p-4">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <h3 className="font-medium">{row.title}</h3>
                <p className="text-sm text-muted">{row.asin}</p>
              </div>
              {row.synthetic ? <Badge tone="demo">DEMO</Badge> : null}
            </div>
            <dl className="grid grid-cols-2 gap-2 text-sm">
              <div>Price <Unknown value={money(row.price)} /></div>
              <div>Sales <Unknown value={count(row.monthlySales)} /></div>
              <div>Offers <Unknown value={count(row.offerCount)} /></div>
              <div>FBA sellers <Unknown value={count(row.fbaSellerCount)} /></div>
              <div>Profit <Unknown value={money(row.netProfit)} /></div>
              <div>Score {row.score === null ? "Incomplete" : row.score}</div>
            </dl>
          </article>
        ))}
      </div>
    </div>
  );
}
