export function localizedTaxonomyPath(paths: string, locale: string): string {
  try {
    const parsed: unknown = JSON.parse(paths);
    if (parsed && typeof parsed === 'object' && Object.hasOwn(parsed, locale)) {
      const path = (parsed as Record<string, unknown>)[locale];
      if (typeof path === 'string' && /^\/(?:collections\/[^/]+|designers\/[^/]+\/(?:collections|tags)\/[^/]+)$/.test(path)) {
        return path;
      }
    }
  } catch {
    // Missing or malformed alternates fall back to the product listing.
  }
  return '/products';
}

export function taxonomyPageNumber(value: string | string[] | undefined): number {
  return typeof value === 'string' && /^[1-9]\d{0,6}$/.test(value) && Number(value) <= 1000000 ? Number(value) : 1;
}
