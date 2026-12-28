import 'server-only';
import { productApiPath } from '@/lib/product-locale';
import { cache } from 'react';
import type { ProductDetail, ProductExtras, ProductPageContent } from '@/services/productService';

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
