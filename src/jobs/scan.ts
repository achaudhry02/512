export type ScanStatus = "queued" | "running" | "paused" | "completed" | "failed" | "cancelled";

export interface ScanRowInput {
  upc: string | null;
  asin: string | null;
  brand: string | null;
  title: string | null;
  cost: number | null;
  pack: number | null;
  sku: string | null;
}

export interface ScanRowOutput {
  index: number;
  status: "done" | "failed" | "unknown";
  asin: string | null;
  message: string;
  synthetic: boolean;
}

export interface ScanJob {
  id: string;
  userId: string;
  status: ScanStatus;
  rows: ScanRowInput[];
  results: ScanRowOutput[];
  cursor: number;
  attemptsOnCurrent: number;
  maxAttempts: number;
  spendUsd: number;
  spendCapUsd: number;
  rowCostUsd: number;
  cancelRequested: boolean;
  error: string | null;
  nextAttemptAt: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface ScanDeps {
  now: () => number;
  handleRow: (row: ScanRowInput, index: number) => Promise<ScanRowOutput>;
  maxRows?: number;
}

export async function advanceScan(job: ScanJob, deps: ScanDeps): Promise<ScanJob> {
  const now = deps.now();
  if (job.cancelRequested) {
    job.status = "cancelled";
    job.updatedAt = new Date(now).toISOString();
    return job;
  }
  if (job.status === "completed" || job.status === "cancelled" || job.status === "failed") return job;
  if (job.nextAttemptAt !== null && job.nextAttemptAt > now) return job;
  if (job.spendUsd >= job.spendCapUsd && job.rowCostUsd > 0) {
    job.status = "paused";
    job.error = "Spend cap reached.";
    job.updatedAt = new Date(now).toISOString();
    return job;
  }
  job.status = "running";
  const limit = deps.maxRows ?? job.rows.length;
  let processed = 0;
  while (job.cursor < job.rows.length && processed < limit) {
    if (job.cancelRequested) {
      job.status = "cancelled";
      break;
    }
    if (job.spendUsd + job.rowCostUsd > job.spendCapUsd) {
      job.status = "paused";
      job.error = "Spend cap reached.";
      break;
    }
    const row = job.rows[job.cursor]!;
    try {
      const result = await deps.handleRow(row, job.cursor);
      job.results.push(result);
      job.cursor += 1;
      job.attemptsOnCurrent = 0;
      job.nextAttemptAt = null;
      job.spendUsd = Math.round((job.spendUsd + job.rowCostUsd) * 1_000_000) / 1_000_000;
      processed += 1;
    } catch (error) {
      job.attemptsOnCurrent += 1;
      if (job.attemptsOnCurrent >= job.maxAttempts) {
        job.results.push({
          index: job.cursor,
          status: "failed",
          asin: null,
          message: error instanceof Error ? error.message : "Row failed.",
          synthetic: false,
        });
        job.cursor += 1;
        job.attemptsOnCurrent = 0;
        job.nextAttemptAt = null;
        processed += 1;
        continue;
      }
      job.nextAttemptAt = now + 250 * 2 ** (job.attemptsOnCurrent - 1);
      job.error = "Row failed and will be retried.";
      break;
    }
  }
  if (job.cursor >= job.rows.length && job.status === "running") job.status = "completed";
  job.updatedAt = new Date(deps.now()).toISOString();
  return job;
}
