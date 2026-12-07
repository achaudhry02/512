import { z } from "zod";
import { sanitizeUntrustedText } from "./sanitize";

export const MAX_IMPORT_BYTES = 2_000_000;
export const MAX_IMPORT_ROWS = 2_000;

export interface CatalogImportRow {
  upc: string | null;
  asin: string | null;
  brand: string | null;
  title: string | null;
  cost: number | null;
  pack: number | null;
  sku: string | null;
}

const rawRow = z.object({
  upc: z.union([z.string(), z.number()]).optional().nullable(),
  asin: z.union([z.string(), z.number()]).optional().nullable(),
  brand: z.union([z.string(), z.number()]).optional().nullable(),
  title: z.union([z.string(), z.number()]).optional().nullable(),
  cost: z.union([z.string(), z.number()]).optional().nullable(),
  pack: z.union([z.string(), z.number()]).optional().nullable(),
  sku: z.union([z.string(), z.number()]).optional().nullable(),
});

function text(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  return sanitizeUntrustedText(String(value));
}

function money(value: string | number | null | undefined): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const parsed = Number(raw.replace(/[$,]/g, ""));
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100_000) return null;
  return Math.round(parsed * 100) / 100;
}

function packOf(value: string | number | null | undefined): number | null {
  const raw = text(value);
  if (raw === null) return null;
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 10_000) return null;
  return parsed;
}

export function parseCatalogRecords(records: unknown[]): { rows: CatalogImportRow[]; errors: string[] } {
  if (records.length > MAX_IMPORT_ROWS) {
    return { rows: [], errors: [`File has more than ${MAX_IMPORT_ROWS} rows.`] };
  }
  const rows: CatalogImportRow[] = [];
  const errors: string[] = [];
  records.forEach((record, index) => {
    const parsed = rawRow.safeParse(record);
    if (!parsed.success) {
      errors.push(`Row ${index + 1} is not a valid object.`);
      return;
    }
    const row: CatalogImportRow = {
      upc: text(parsed.data.upc),
      asin: text(parsed.data.asin)?.toUpperCase() ?? null,
      brand: text(parsed.data.brand),
      title: text(parsed.data.title),
      cost: money(parsed.data.cost),
      pack: packOf(parsed.data.pack),
      sku: text(parsed.data.sku),
    };
    if (!row.upc && !row.asin && !row.title) {
      errors.push(`Row ${index + 1} needs a UPC, ASIN, or title.`);
      return;
    }
    if (row.asin && !/^[A-Z0-9]{10}$/.test(row.asin)) {
      errors.push(`Row ${index + 1} ASIN is not 10 letters or digits.`);
      row.asin = null;
    }
    rows.push(row);
  });
  return { rows, errors };
}
