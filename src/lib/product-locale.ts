export function productApiPath(path: string, locale: string, params = new URLSearchParams()): string {
  const query = new URLSearchParams(params);
  query.set('locale', locale);
  return `/v1/${path}?${query}`;
}
export function localizedProductPath(pathname: string, defaultSlug: string | null): string {
  return defaultSlug && /^\/products\/[^/]+\/?$/.test(pathname) ? `/products/${encodeURIComponent(defaultSlug)}` : pathname;
}
