const MAX_TEXT = 500;

/**
 * Imported files and third-party pages are data, not instructions.
 * This strips control characters and spreadsheet formula prefixes.
 * It does not interpret the text.
 */
export function sanitizeUntrustedText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const stripped = value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/^[=+\-@\t\r]+/, "")
    .trim()
    .slice(0, MAX_TEXT);
  return stripped.length ? stripped : null;
}

export function asUntrusted(value: string | null): { untrusted: true; text: string | null } {
  return { untrusted: true, text: value };
}
