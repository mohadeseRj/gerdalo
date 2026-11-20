export function formatProductPrice(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

export function productImageUrl(path: string | null, apiUrl: string): string | undefined {
  if (!path) return undefined;
  try {
    const url = new URL(path, new URL(apiUrl).origin);
    return ['http:', 'https:'].includes(url.protocol) ? url.href : undefined;
  } catch { return undefined; }
}
