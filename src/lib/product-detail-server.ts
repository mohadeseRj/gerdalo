import 'server-only';
import { cache } from 'react';
import type { ProductDetail } from '@/services/productService';
export const getProductDetail = cache(async (slug: string): Promise<ProductDetail | null> => {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const response = await fetch(`${base.replace(/\/$/, '')}/v1/products/${encodeURIComponent(slug)}`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error('Product request failed');
  return response.json();
});
