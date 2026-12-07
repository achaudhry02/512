import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

const BLOCKED_HOSTS = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata",
  "instance-data",
]);

export async function assertSafeImportUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("URL is not valid.");
  }
  if (url.protocol !== "https:") throw new Error("Only https URLs can be imported.");
  if (url.username || url.password) throw new Error("URLs with credentials are not allowed.");
  if (url.port && url.port !== "443") throw new Error("Only port 443 is allowed.");
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host.endsWith(".amazon.com") || host === "amazon.com" || host === "amzn.to") {
    throw new Error("Amazon pages are not imported. Use an authorized data provider.");
  }
  if (BLOCKED_HOSTS.has(host) || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) {
    throw new Error("That host is not allowed.");
  }
  if (isIP(host)) {
    if (isPrivateAddress(host)) throw new Error("Private network addresses are not allowed.");
  } else {
    const records = await lookup(host, { all: true, verbatim: true });
    if (records.length === 0) throw new Error("Host did not resolve.");
    for (const record of records) {
      if (isPrivateAddress(record.address)) throw new Error("Host resolves to a private network address.");
    }
  }
  return url;
}

export function isPrivateAddress(address: string): boolean {
  const ip = address.toLowerCase();
  if (ip === "::1" || ip === "0.0.0.0") return true;
  if (ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;
  const v4 = ip.startsWith("::ffff:") ? ip.slice(7) : ip;
  const parts = v4.split(".").map(Number);
  if (parts.length !== 4 || parts.some((part) => !Number.isInteger(part) || part < 0 || part > 255)) {
    return ip.includes(":");
  }
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b !== undefined && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b !== undefined && b >= 64 && b <= 127) return true;
  return false;
}

export async function fetchImportBody(raw: string): Promise<{ bytes: Buffer; filename: string }> {
  let current = await assertSafeImportUrl(raw);
  for (let hop = 0; hop < 3; hop += 1) {
    const response = await fetch(current, { redirect: "manual", signal: AbortSignal.timeout(8000) });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Redirect was missing a location.");
      current = await assertSafeImportUrl(new URL(location, current).toString());
      continue;
    }
    if (!response.ok) throw new Error("The file URL did not return a file.");
    const contentType = response.headers.get("content-type") ?? "";
    if (/text\/html/i.test(contentType)) throw new Error("HTML pages are not imported.");
    const reader = response.body?.getReader();
    if (!reader) throw new Error("The file URL had no body.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    const limit = 2_000_000;
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      total += next.value.byteLength;
      if (total > limit) throw new Error("File exceeds the 2 MB import limit.");
      chunks.push(next.value);
    }
    const bytes = Buffer.concat(chunks);
    if (bytes.subarray(0, 32).toString("utf8").toLowerCase().includes("<html")) {
      throw new Error("HTML pages are not imported.");
    }
    const filename = current.pathname.split("/").pop() || "import.csv";
    return { bytes, filename };
  }
  throw new Error("Too many redirects.");
}
