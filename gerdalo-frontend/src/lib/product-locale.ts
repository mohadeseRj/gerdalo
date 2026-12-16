export function productApiPath(path: string, locale: string, params = new URLSearchParams()): string {
  const query = new URLSearchParams(params);
  query.set('locale', locale);
  return `/v1/${path}?${query}`;
}
export function localizedProductPath(pathname: string, slug: string | null): string {
  if (/^\/products\/all\/?$/.test(pathname)) return pathname;
  if (!/^\/products\/[^/]+\/?$/.test(pathname)) return pathname;
  return slug ? `/products/${encodeURIComponent(slug)}` : '/products/';
}
