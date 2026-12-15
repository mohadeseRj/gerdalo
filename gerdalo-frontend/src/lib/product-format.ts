const persianColorKeywords = new Map([
  ['سفید', 'white'], ['مشکی', 'black'], ['سیاه', 'black'], ['خاکستری', 'gray'], ['طوسی', 'gray'],
  ['قرمز', 'red'], ['زرد', 'yellow'], ['آبی', 'blue'], ['سبز', 'green'], ['نارنجی', 'orange'],
  ['بنفش', 'purple'], ['صورتی', 'pink'], ['قهوه‌ای', 'brown'],
]);

export function swatchColor(label: string, swatch: string) {
  if (/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(swatch)) return swatch;
  const value = persianColorKeywords.get(label) ?? swatch;
  return /^[a-z]+$/i.test(value) ? value : undefined;
}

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
