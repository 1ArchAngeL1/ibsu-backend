import { timingSafeEqual } from "node:crypto";

/**
 * The website's server proves it is the website with the secret both sides
 * already hold for previews (PREVIEW_SECRET here, CMS_PREVIEW_SECRET there),
 * sent in `x-site-secret`. It never reaches a browser.
 */
export const SITE_SECRET_HEADER = "x-site-secret";

/** Compared in constant time, so the answer's timing gives nothing away. */
export function sameSecret(given: string | undefined, expected: string): boolean {
  if (!given || !expected) return false;
  const x = Buffer.from(given);
  const y = Buffer.from(expected);
  return x.length === y.length && timingSafeEqual(x, y);
}
