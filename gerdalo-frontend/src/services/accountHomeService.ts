import apiClient from '@/lib/api-client';

export type Waiting =
  | { kind: 'payment'; order: number }
  | { kind: 'revision'; order: number; project: string | null }
  | { kind: 'contact'; order: number }
  | { kind: 'seller' }
  | { kind: 'profile'; fields: string[] };

/** One kept design with what it can be ordered as today; `reason` says why it cannot. */
export type SavedDesign = {
  id: string; product: string; variant: number;
  variants: { id: number; price: number; color: string | null; size: string | null }[];
  reason: 'approval' | 'design' | 'stock' | 'stopped' | null;
};

const account = <T>(locale: string, path: string, options: { method?: string; body?: string; signal?: AbortSignal } = {}) =>
  apiClient<T>(`/${locale}/v1/account${path}`, { requiresAuth: true, cache: 'no-store', ...options });

export const accountHome = {
  waiting: (locale: string, signal: AbortSignal) => account<{ data: Waiting[] }>(locale, '/waiting', { signal }),
  savedDesigns: (locale: string, signal?: AbortSignal) => account<{ data: SavedDesign[] }>(locale, '/saved-designs', { signal }),
  orderDesign: (locale: string, project: string, variant: number, request: string) =>
    account<{ added: number }>(locale, `/saved-designs/${project}/cart`, {
      method: 'POST', body: JSON.stringify({ variant_id: variant, request_id: request }),
    }),
  rename: (locale: string, job: number, name: string) =>
    account<{ name: string }>(locale, `/private-products/${job}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
};
