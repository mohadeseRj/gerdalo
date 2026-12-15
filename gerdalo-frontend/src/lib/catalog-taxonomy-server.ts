import { cache } from 'react';
import type { Metadata } from 'next';
import { getCanonicalPathname, getSiteOrigin } from '@/lib/canonical-path';
import { robotsFromIndexability } from '@/lib/seo-metadata';
import type { ProductPage } from '@/services/productService';
import type { FilterSection, PublicFilter } from '@/services/catalogFilterService';

export function taxonomyPathname(locale: string, path: string): string {
  return getCanonicalPathname(locale, path.split('/').filter(Boolean));
}

export function taxonomyApiUrl(locale: string, path: string, page = 1, filters = ''): string {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const query = new URLSearchParams(filters);
  query.set('locale', locale);
  query.set('page', String(page));
  return `${base.replace(/\/$/, '')}/v1${path}?${query}`;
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

export type CatalogTaxonomy = {
  name: string;
  designer_name: string | null;
  path: string;
  locale: string;
  available_locales: string[];
  localized_paths: Record<string, string>;
  is_indexable: boolean;
  products: ProductPage;
  description?: string | null;
  image_url?: string | null;
};

export const getPublicTaxonomy = cache(async (locale: string, path: string, page = 1, filters = ''): Promise<CatalogTaxonomy | null> => {
  const response = await fetch(taxonomyApiUrl(locale, path, page, filters), { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load public collection or tag.');
  return response.json();
});

export async function getTaxonomyFilters(locale: string, section: FilterSection): Promise<PublicFilter[]> {
  const response = await fetch(taxonomyApiUrl(locale, '/catalog-filters', 1, new URLSearchParams({ section }).toString()), {
    cache: 'no-store', signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) throw new Error('Unable to load catalog filters.');
  return response.json();
}

export function taxonomyPageHref(locale: string, path: string, page: number, filters = ''): string {
  const query = new URLSearchParams(filters);
  if (page > 1) query.set('page', String(page));
  return taxonomyPathname(locale, path) + (query.size ? '?' + query.toString() : '');
}

export function taxonomyMetadata(entry: CatalogTaxonomy, page: number): Metadata {
  const paths = Object.fromEntries(entry.available_locales.flatMap(locale => {
    const path = entry.localized_paths[locale];
    return path ? [[locale, path]] : [];
  }));
  const origin = getSiteOrigin();
  return {
    title: entry.designer_name ? `${entry.name} | ${entry.designer_name}` : entry.name,
    description: entry.description?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined,
    robots: robotsFromIndexability(entry.is_indexable),
    alternates: {
      canonical: origin + taxonomyPageHref(entry.locale, entry.path, page),
      languages: Object.fromEntries(Object.entries(paths).map(([locale, path]) => [locale, origin + taxonomyPathname(locale, path)])),
    },
    other: { 'catalog-taxonomy-paths': JSON.stringify(paths) },
  };
}
