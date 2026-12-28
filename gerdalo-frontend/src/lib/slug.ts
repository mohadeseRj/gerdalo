/** A route parameter arrives percent encoded (Persian slugs); it must reach the API encoded exactly once. */
export function apiSlug(param: string): string | null {
  try { return encodeURIComponent(decodeURIComponent(param)); }
  catch { return null; }
}
