import { cache } from 'react';
import { taxonomyApiUrl } from '@/lib/catalog-taxonomy-server';
import type { ProductPage } from '@/services/productService';

export type CollectionCard = {
  name: string;
  path: string;
  products_count: number;
  image_url: string | null;
  fallback_image_url: string | null;
};

export type CollectionIntro = {
  id: number;
  name: string;
  designer_name: string | null;
  designer: { name: string; path: string; avatar_url: string | null } | null;
  path: string;
  locale: string;
  available_locales: string[];
  localized_paths: Record<string, string>;
  is_indexable: boolean;
  image_url: string | null;
  fallback_image_url: string | null;
  description?: string | null;
  seo: { title: string | null; description: string | null };
  products_count: number;
};

export type CollectionProducts = CollectionIntro & {
  products: ProductPage;
  unavailable: boolean;
  categories: { value: number; label: string }[];
  others: CollectionCard[];
};

export type CollectionList = { data: CollectionCard[]; total: number; current_page: number; last_page: number };

export const collectionSorts = ['newest', 'bestseller', 'price_asc', 'price_desc'] as const;

async function read<T>(url: string): Promise<T | null> {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Unable to load the collection.');
  return response.json();
}

export const getCollectionList = cache((locale: string, page: number) =>
  read<CollectionList>(taxonomyApiUrl(locale, '/collections', page)));

/** What stands even when the products cannot be read (F-454). */
export const getCollectionIntro = cache((locale: string, path: string) =>
  read<CollectionIntro>(taxonomyApiUrl(locale, path, 1, 'intro=1')));

export const getCollectionProducts = (locale: string, path: string, page: number, query: string) =>
  read<CollectionProducts>(taxonomyApiUrl(locale, path, page, query));
