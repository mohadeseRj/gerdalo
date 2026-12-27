import apiClient from '@/lib/api-client';

export type Tier = { from: number; amount: number };
export type PriceRates = {
  production: Tier[]; design: Tier[]; platform: Tier[]; packaging: Tier[];
  factor: number; rate: number | null; include_print: boolean; additions: Record<string, number>;
};
export type PriceInfo = {
  ready: boolean; revision: number; rates: PriceRates | null; affected: number;
  variants: { key: string; name: string; price: number }[];
  versions: { revision: number; editor: string; created_at: string }[];
};
export type Display = { production: number; design: number; platform: number };
export type QuoteLine = { variant_id: number; unit: number; total: number; display: Display; discount: number; original_unit: number; discount_amount: number; saving_percent: number };
export type Simulation = {
  old: number | null; new: number; affected: number;
  quote: { total: number; lines: { unit: number; display: Display; net: Display & { packaging: number; variable: number } }[] };
};

const base = '/v1/admin/catalog/prices';
const auth = { requiresAuth: true, cache: 'no-store' } as const;

export const prices = {
  models: (signal: AbortSignal) => apiClient<{ id: number; name: string; price_ready: boolean }[]>(base, { ...auth, signal }),
  table: (id: number, signal: AbortSignal) => apiClient<PriceInfo>(base + '/' + id, { ...auth, signal }),
  version: (id: number, revision: number) => apiClient<PriceRates>(base + '/' + id + '/versions/' + revision, auth),
  simulate: (id: number, data: object, signal: AbortSignal) => apiClient<Simulation>(base + '/' + id + '/simulate', {
    ...auth, method: 'POST', signal, body: JSON.stringify(data),
  }),
  apply: (id: number, revision: number, rates: PriceRates) => apiClient<PriceInfo>(base + '/' + id, {
    ...auth, method: 'PUT', body: JSON.stringify({ revision, rates }),
  }),
  approve: (id: number, basis: string, limit: number) => apiClient(base + '/approval/' + id, {
    ...auth, method: 'PUT', body: JSON.stringify({ basis, limit }),
  }),
  quote: (items: { product_id?: number; variant_id: number; quantity: number; areas?: number[]; design_ids?: number[] }[], signal: AbortSignal) =>
    apiClient<{ lines: QuoteLine[]; total: number }>('/v1/catalog/quote', {
      method: 'POST', body: JSON.stringify({ items }), signal, cache: 'no-store', disable401Redirect: true,
    }),
};
