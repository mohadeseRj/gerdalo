import 'server-only';
import { productApiPath } from '@/lib/product-locale';
import { cache } from 'react';
import type { ProductDetail } from '@/services/productService';
export const getProductDetail = cache(async (slug: string, locale: string, deal = false, variant?: string): Promise<ProductDetail | null> => {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const params = variant && /^\d+$/.test(variant) ? new URLSearchParams({ variant }) : deal ? new URLSearchParams({ deal: '1' }) : undefined;
  const response = await fetch(`${base.replace(/\/$/, '')}${productApiPath(`products/${encodeURIComponent(slug)}`, locale, params)}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Product request failed');
  return response.json();
});
