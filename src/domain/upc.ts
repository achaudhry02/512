export interface UpcLookupProduct {
  asin: string;
  upc: string | null;
  title: string;
}

export function gtinDigits(value: string): string {
  return value.replace(/\D/g, "");
}

/** GTIN check digit for 12, 13, or 14 digit identifiers. */
export function isValidGtin(value: string): boolean {
  const digits = gtinDigits(value);
  if (!/^\d{12,14}$/.test(digits)) return false;
  const numbers = digits.split("").map(Number);
  const check = numbers.pop();
  let sum = 0;
  numbers.reverse().forEach((digit, index) => {
    sum += digit * (index % 2 === 0 ? 3 : 1);
  });
  const calc = (10 - (sum % 10)) % 10;
  return calc === check;
}

export function matchUpcToAsins(value: string, products: UpcLookupProduct[]): {
  valid: boolean;
  asins: string[];
  ambiguous: boolean;
} {
  if (!isValidGtin(value)) return { valid: false, asins: [], ambiguous: false };
  const needle = gtinDigits(value);
  const asins = products
    .filter((product) => product.upc && gtinDigits(product.upc) === needle)
    .map((product) => product.asin);
  const unique = [...new Set(asins)];
  return { valid: true, asins: unique, ambiguous: unique.length > 1 };
}
