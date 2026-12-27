import apiClient from '@/lib/api-client';
import { authService } from '@/services/auth.service';

export type Scope = 'product' | 'category' | 'color';
export type DiscountDraft = { scope: Scope; targets: string[]; percent: number; starts_at: string; ends_at: string };
export type DiscountInfo = {
  products: { id: number; name: string }[];
  categories: { id: number; name: string }[];
  colors: { key: string; labels: { fa: string } }[];
  rules: { scope: Scope; target: string; percent: number; starts_at: string; ends_at: string }[];
  now: string;
};
export type DiscountPreview = { rows: { product_id: number; name: string; variant_id: number; sku: string; color: string; size: string;
  original: number; final: number; discount: number; percent: number }[] };
export type BulkRow = { kind: 'stock' | 'production' | 'design' | 'platform' | 'packaging'; model_id: number; variant_id: number | null;
  tier: number | null; version: number; amount: number; label?: string; reserved?: number };
export type BulkPreview = { changes: (BulkRow & { line: number; after: number })[]; errors: { line: number; message: string }[] };

const base = '/v1/admin/catalog/';
const auth = { requiresAuth: true, cache: 'no-store' } as const;

export const catalogBulk = {
  discounts: (signal: AbortSignal) => apiClient<DiscountInfo>(base + 'discounts', { ...auth, signal }),
  discount: (draft: DiscountDraft, apply: boolean) => apiClient<DiscountPreview>(base + 'discounts' + (apply ? '' : '/preview'), {
    ...auth, method: 'POST', body: JSON.stringify(draft),
  }),
  models: (signal: AbortSignal) => apiClient<{ id: number; name: string; price_ready: boolean }[]>(base + 'bulk', { ...auth, signal }),
  rows: (id: number, signal: AbortSignal) => apiClient<BulkRow[]>(base + 'bulk/' + id, { ...auth, signal }),
  bulk: (data: File | BulkRow[], apply: boolean) => {
    const file = new FormData();
    if (data instanceof File) file.append('file', data);
    return apiClient<BulkPreview>(base + 'bulk/' + (apply ? 'apply' : 'preview'), {
      ...auth, method: 'POST', body: data instanceof File ? file : JSON.stringify({ rows: data }),
    });
  },
  export: async (id?: number) => {
    const url = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api') + base + 'bulk/export' + (id ? '?models[]=' + id : '');
    const response = await fetch(url, { headers: { Authorization: 'Bearer ' + authService.getToken() }, cache: 'no-store' });
    if (!response.ok) throw new Error();
    const href = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = href;
    link.download = 'catalog.xlsx';
    link.click();
    URL.revokeObjectURL(href);
  },
};
