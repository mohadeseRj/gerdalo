import { getCanonicalPathname } from '@/lib/canonical-path';

export function taxonomyPathname(locale: string, path: string): string {
  return getCanonicalPathname(locale, path.split('/').filter(Boolean));
}

export function taxonomyApiUrl(locale: string, path: string, page = 1): string {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return `${base.replace(/\/$/, '')}/v1${path}?${new URLSearchParams({ locale, page: String(page) })}`;
}

type SitemapCollection = { path: string; updated_at: string | null; is_indexable: boolean };

export async function fetchSitemapCollections(locale: string): Promise<SitemapCollection[]> {
  const entries: SitemapCollection[] = [];
  let page = 1;
  let lastPage = 1;
  do {
    try {
      const response = await fetch(taxonomyApiUrl(locale, '/catalog-sitemap/collections', page), {
        cache: 'no-store',
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) break;
      const result: { data: SitemapCollection[]; last_page: number } = await response.json();
      entries.push(...result.data.filter(entry => entry.is_indexable));
      lastPage = result.last_page;
    } catch {
      break;
    }
    page++;
  } while (page <= lastPage);

  return entries;
}
