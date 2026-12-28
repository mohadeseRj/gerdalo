import 'server-only';
import { productApiPath } from '@/lib/product-locale';
import { cache } from 'react';
import type { ProductDetail, ProductExtras, ProductPageContent } from '@/services/productService';
import type { RawProductPage } from '@/services/rawCatalogService';
import type { DesignPage } from '@/services/designService';

function request(path: string) {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return fetch(`${base.replace(/\/$/, '')}${path}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
}

export const getProductDetail = cache(async (slug: string, locale: string, deal = false, variant?: string): Promise<ProductDetail | null> => {
  const params = variant && /^\d+$/.test(variant) ? new URLSearchParams({ variant }) : deal ? new URLSearchParams({ deal: '1' }) : undefined;
  const response = await request(productApiPath(`products/${encodeURIComponent(slug)}`, locale, params));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Product request failed');
  return response.json();
});

/** Raw models share the product address; a slug is either one or the other. */
export const getRawProductPage = cache(async (slug: string, locale: string): Promise<RawProductPage | null> => {
  let name: string;
  try { name = decodeURIComponent(slug); }
  catch { return null; }
  const response = await request(productApiPath(`raw-products/${encodeURIComponent(name)}/page`, locale));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Product request failed');
  return response.json();
});

export const getProductExtras = cache(async (id: number, locale: string): Promise<ProductExtras> => {
  const response = await request(productApiPath(`products/${id}/details`, locale));
  if (!response.ok) throw new Error('Product request failed');
  return response.json();
});

/** Purchase benefits and shipping methods; the page still sells without them. */
export async function getProductPageContent(locale: string): Promise<ProductPageContent> {
  try {
    const response = await request(productApiPath('site-content/product', locale));
    if (response.ok) return response.json();
  } catch {
    // Optional content.
  }
  return { benefits: [], shipping: [] };
}

/** The gallery design page; a design that is unpublished or whose designer is stopped does not exist. */
export const getDesignPage = cache(async (slug: string, locale: string,
  query: { products?: string; from?: string; category?: string }): Promise<DesignPage | null> => {
  let name: string;
  try { name = decodeURIComponent(slug); }
  catch { return null; }
  const params = new URLSearchParams(Object.entries({ products: query.products, from: query.from, category: query.category })
    .flatMap(([key, value]) => typeof value === 'string' ? [[key, value]] : []));
  const response = await request(productApiPath(`design-pages/${encodeURIComponent(name)}`, locale, params));
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Design request failed');
  return response.json();
});
