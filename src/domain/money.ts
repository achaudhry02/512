/** Integer cents keep profit math deterministic. */

export function toCents(dollars: number): number {
  if (!Number.isFinite(dollars)) {
    throw new Error("Amount is not a finite number");
  }
  return Math.round(dollars * 100);
}

export function fromCents(cents: number): number {
  return cents / 100;
}

export function formatUsd(cents: number | null | undefined): string {
  if (cents === null || cents === undefined) return "Unknown";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);
}

export function formatPct(ratio: number | null | undefined): string {
  if (ratio === null || ratio === undefined) return "Unknown";
  return `${(ratio * 100).toFixed(1)}%`;
}

export function formatCount(value: number | null | undefined): string {
  if (value === null || value === undefined) return "Unknown";
  return new Intl.NumberFormat("en-US").format(value);
}
