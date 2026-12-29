import apiClient from '@/lib/api-client';
import type { AdminLanguage } from '@/services/catalogAdminService';
import { designerEndpoint } from '@/services/designerService';
import type { Paged } from '@/services/designerWorkflowService';

export type TaxonomyKind = 'collections' | 'tags';
export type TaxonomyTranslation = {
  name?: string | null;
  slug?: string | null;
  description?: string | null;
  status?: 'draft' | 'published';
  published_at?: string | null;
};
export type TaxonomyDesigner = { id: number; first_name: string; last_name: string };
export type TaxonomyProduct = { id: number; name: string; main_image_url?: string | null };
export type TaxonomyEntry = {
  id: number;
  designer_id: number | null;
  designer: TaxonomyDesigner | null;
  is_active: boolean;
  is_blocked: boolean;
  image_url: string | null;
  position: number | null;
  version: number;
  created_at: string;
  updated_at: string;
  products_count: number;
  public_count: number;
  translations: Record<string, TaxonomyTranslation>;
  // Collections only.
  published_at?: string | null;
  review_status?: 'pending' | 'changes' | null;
  review_note?: string | null;
  stop_reason?: string | null;
  starts_at?: string | null;
  ends_at?: string | null;
  seo?: Record<string, { title?: string | null; description?: string | null }>;
  views?: number;
  proposal?: { names: Record<string, string>; image_url: string | null } | null;
};
export type TaxonomyDetail = TaxonomyEntry & { products: TaxonomyProduct[] };
export type TaxonomyInput = Partial<Pick<TaxonomyEntry,
  'designer_id' | 'version' | 'is_active' | 'is_blocked' | 'translations' | 'position' | 'stop_reason' | 'starts_at' | 'ends_at' | 'seo'>>
  & { product_ids?: number[]; remove_image?: boolean };

const options = { requiresAuth: true, cache: 'no-store' } as const;
export function createTaxonomyService(base: string) {
  const endpoint = (type: TaxonomyKind) => `${base}/${type}`;
  return {
    languages: (signal?: AbortSignal) => apiClient<AdminLanguage[]>('/v1/languages', { ...options, signal }),
    list: (type: TaxonomyKind, query: URLSearchParams, signal?: AbortSignal) =>
      apiClient<Paged<TaxonomyEntry>>(`${endpoint(type)}?${query}`, { ...options, signal }),
    detail: (type: TaxonomyKind, id: number, locale: string) =>
      apiClient<{ data: TaxonomyDetail }>(`${endpoint(type)}/${id}?locale=${locale}`, options),
    products: (type: TaxonomyKind, query: URLSearchParams, signal: AbortSignal) =>
      apiClient<Paged<TaxonomyProduct>>(`${endpoint(type)}/products?${query}`, { ...options, signal }),
    save(type: TaxonomyKind, input: TaxonomyInput, locale: string, id?: number, image?: File) {
      let method = id === undefined ? 'POST' : 'PUT';
      let body: BodyInit = JSON.stringify(input);
      if (image) {
        const form = new FormData();
        if (id !== undefined) form.set('_method', 'PUT');
        form.set('payload', JSON.stringify(input));
        form.set('image', image);
        body = form;
        method = 'POST';
      }
      return apiClient<{ data: TaxonomyDetail }>(
        `${endpoint(type)}${id === undefined ? '' : '/' + id}${locale ? '?locale=' + encodeURIComponent(locale) : ''}`, { ...options, method, body },
      );
    },
    destroy: (type: TaxonomyKind, id: number, version: number) =>
      apiClient<void>(`${endpoint(type)}/${id}`, { ...options, method: 'DELETE', body: JSON.stringify({ version }) }),
    review: (id: number, action: 'submit' | 'withdraw', version: number) =>
      apiClient<void>(`${base}/collections/${id}/${action}`, { ...options, method: 'POST', body: JSON.stringify({ version }) }),
    limit: () => apiClient<{ data: { limit: number; active: number } }>(`${base}/collection-limit`, options),
  };
}

export type TaxonomyService = ReturnType<typeof createTaxonomyService>;
export type TaxonomyOwnerSearch = (query: URLSearchParams, signal: AbortSignal) => Promise<Paged<TaxonomyDesigner>>;
export const designerTaxonomyService = createTaxonomyService(designerEndpoint);
