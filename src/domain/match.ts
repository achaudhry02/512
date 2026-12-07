import type { CatalogProduct, MatchClass, SupplierCandidate } from "./types";

export interface MatchResult {
  supplierId: string;
  supplierName: string;
  matchClass: MatchClass;
  reasons: string[];
  wholesaleCost: number | null;
  country: string | null;
  synthetic: boolean;
}

const STOP = new Set(["the", "and", "with", "for", "a", "an", "of", "to", "pack", "count", "new"]);

export function normalizeTokenText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

export function brandKey(value: string | null): string | null {
  if (!value) return null;
  const key = normalizeTokenText(value);
  return key.length ? key : null;
}

export function titleTokens(value: string): Set<string> {
  const tokens = normalizeTokenText(value)
    .split(" ")
    .filter((token) => token.length > 1 && !STOP.has(token));
  return new Set(tokens);
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  const union = a.size + b.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

export function digitsOnly(value: string | null): string | null {
  if (!value) return null;
  const digits = value.replace(/\D/g, "");
  return digits.length ? digits : null;
}

function attrKey(value: string | null): string | null {
  if (!value) return null;
  const key = normalizeTokenText(value);
  return key.length ? key : null;
}

function isAmazonUrl(url: string | null): boolean {
  if (!url) return false;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === "amazon.com" || host.endsWith(".amazon.com") || host === "amzn.to";
  } catch {
    return false;
  }
}

/**
 * Match a wholesale row to a catalog product.
 * Free-text notes are ignored so untrusted page or file text cannot change the class.
 */
export function matchSupplier(product: CatalogProduct, supplier: SupplierCandidate): MatchResult {
  const reasons: string[] = [];
  const productUpc = digitsOnly(product.upc);
  const supplierUpc = digitsOnly(supplier.upc);
  const productBrand = brandKey(product.brand);
  const supplierBrand = brandKey(supplier.brand);
  const similarity = jaccard(titleTokens(product.title), titleTokens(supplier.title));

  const finish = (matchClass: MatchClass): MatchResult => ({
    supplierId: supplier.supplierId,
    supplierName: supplier.supplierName,
    matchClass,
    reasons,
    wholesaleCost: supplier.wholesaleCost,
    country: supplier.country,
    synthetic: supplier.synthetic || product.synthetic,
  });

  if (isAmazonUrl(supplier.url)) {
    reasons.push("Supplier URL is an Amazon listing, not a wholesale source.");
    return finish("rejected");
  }
  if (supplier.hazardous === true) {
    reasons.push("Supplier marked the item hazardous.");
    return finish("rejected");
  }
  if (productUpc && supplierUpc && productUpc !== supplierUpc) {
    reasons.push("UPC/EAN values conflict.");
    return finish("rejected");
  }
  if (productBrand && supplierBrand && productBrand !== supplierBrand) {
    reasons.push("Brand names conflict.");
    return finish("rejected");
  }

  const upcMatch = Boolean(productUpc && supplierUpc && productUpc === supplierUpc);
  const brandMatch = Boolean(productBrand && supplierBrand && productBrand === supplierBrand);
  const packKnown = product.packQuantity !== null && supplier.packQuantity !== null;
  const packMatch = packKnown && product.packQuantity === supplier.packQuantity;
  const packConflict = packKnown && product.packQuantity !== supplier.packQuantity;
  const sizeA = attrKey(product.sizeLabel);
  const sizeB = attrKey(supplier.sizeLabel);
  const colorA = attrKey(product.color);
  const colorB = attrKey(supplier.color);
  const variationConflict = Boolean((sizeA && sizeB && sizeA !== sizeB) || (colorA && colorB && colorA !== colorB));

  if (packConflict) reasons.push("Pack quantity does not match.");
  if (variationConflict) reasons.push("Size or color does not match.");
  if (!productBrand || !supplierBrand) reasons.push("Brand is missing on one side.");
  if (!packKnown) reasons.push("Pack quantity is unknown on one side.");
  if (upcMatch) reasons.push("Identifier matches.");
  if (brandMatch) reasons.push("Brand matches.");
  if (similarity > 0) reasons.push(`Title token overlap is ${similarity.toFixed(2)}.`);

  if (variationConflict || packConflict) return finish("questionable");

  if (upcMatch && brandMatch && packMatch && !variationConflict) {
    reasons.push("Identifier, brand, pack, and variation attributes agree.");
    return finish("exact");
  }
  if (upcMatch && (brandMatch || !productBrand || !supplierBrand) && !packConflict) {
    reasons.push("Identifier matches, but pack or brand is not fully confirmed.");
    return finish("probable");
  }
  if (brandMatch && packMatch && similarity >= 0.6) {
    reasons.push("Brand and pack match with strong title overlap. No shared identifier.");
    return finish("probable");
  }
  if (brandMatch && similarity >= 0.35) {
    reasons.push("Brand matches, but the title or pack evidence is weak.");
    return finish("questionable");
  }
  reasons.push("Not enough agreement to treat this as the same product.");
  return finish("rejected");
}

export function matchSuppliers(product: CatalogProduct): MatchResult[] {
  return product.suppliers.map((supplier) => matchSupplier(product, supplier));
}

export function bestMatch(matches: MatchResult[]): MatchResult | null {
  const order: MatchClass[] = ["exact", "probable", "questionable", "rejected"];
  for (const level of order) {
    const found = matches.find((match) => match.matchClass === level);
    if (found) return found;
  }
  return null;
}
