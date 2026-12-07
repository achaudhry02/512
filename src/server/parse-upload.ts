import Papa from "papaparse";
import { MAX_IMPORT_BYTES, parseCatalogRecords } from "@/domain/catalog-rows";

export async function parseUpload(filename: string, bytes: Buffer) {
  if (bytes.byteLength > MAX_IMPORT_BYTES) {
    return { rows: [], errors: ["File exceeds the 2 MB import limit."] };
  }
  const lower = filename.toLowerCase();
  if (lower.endsWith(".xlsx")) return parseXlsx(bytes);
  if (lower.endsWith(".csv") || lower.endsWith(".txt")) return parseCsv(bytes.toString("utf8"));
  return { rows: [], errors: ["Upload a CSV or XLSX file."] };
}

function parseCsv(text: string) {
  const parsed = Papa.parse<Record<string, unknown>>(text, { header: true, skipEmptyLines: true });
  const errors = parsed.errors.map((error) => error.message);
  const records = (parsed.data ?? []).map((row) => normalizeKeys(row));
  const result = parseCatalogRecords(records);
  return { rows: result.rows, errors: [...errors, ...result.errors] };
}

async function parseXlsx(bytes: Buffer) {
  const ExcelJS = await import("exceljs");
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(bytes as unknown as ArrayBuffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return { rows: [], errors: ["Workbook has no sheet."] };
  const headerRow = sheet.getRow(1);
  const headers: string[] = [];
  headerRow.eachCell({ includeEmpty: true }, (cell, col) => {
    headers[col - 1] = String(cell.text ?? "").trim().toLowerCase();
  });
  const records: Record<string, unknown>[] = [];
  sheet.eachRow((row, index) => {
    if (index === 1) return;
    const record: Record<string, unknown> = {};
    headers.forEach((header, col) => {
      if (!header) return;
      record[header] = row.getCell(col + 1).text;
    });
    records.push(record);
  });
  return parseCatalogRecords(records);
}

function normalizeKeys(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(row)) {
    out[key.trim().toLowerCase()] = value;
  }
  return out;
}
