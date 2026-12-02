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
export type TaxonomyProduct = { id: number; name: string };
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
};
export type TaxonomyDetail = TaxonomyEntry & { products: TaxonomyProduct[] };
export type TaxonomyInput = Partial<Pick<TaxonomyEntry, 'designer_id' | 'version' | 'is_active' | 'is_blocked' | 'translations' | 'position'>>
  & { product_ids?: number[]; remove_image?: boolean };

const adminEndpoint = '/v1/admin/catalog';
const options = { requiresAuth: true, cache: 'no-store' } as const;
export const taxonomyEndpoint = (admin: boolean, type: TaxonomyKind) =>
  `${admin ? adminEndpoint : designerEndpoint}/${type}`;

export const taxonomyService = {
  languages: (signal?: AbortSignal) => apiClient<AdminLanguage[]>('/v1/languages', { ...options, signal }),
  list: (admin: boolean, type: TaxonomyKind, query: URLSearchParams, signal?: AbortSignal) =>
    apiClient<Paged<TaxonomyEntry>>(`${taxonomyEndpoint(admin, type)}?${query}`, { ...options, signal }),
  detail: (admin: boolean, type: TaxonomyKind, id: number, locale: string) =>
    apiClient<{ data: TaxonomyDetail }>(`${taxonomyEndpoint(admin, type)}/${id}?locale=${locale}`, options),
  products: (admin: boolean, type: TaxonomyKind, query: URLSearchParams, signal: AbortSignal) =>
    apiClient<Paged<TaxonomyProduct>>(`${taxonomyEndpoint(admin, type)}/products?${query}`, { ...options, signal }),
  designers: (query: URLSearchParams, signal: AbortSignal) =>
    apiClient<Paged<TaxonomyDesigner>>(`${adminEndpoint}/taxonomy-designers?${query}`, { ...options, signal }),
  save(admin: boolean, type: TaxonomyKind, input: TaxonomyInput, locale: string, id?: number, image?: File) {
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
      `${taxonomyEndpoint(admin, type)}${id === undefined ? '' : '/' + id}${locale ? '?locale=' + encodeURIComponent(locale) : ''}`, { ...options, method, body },
    );
  },
  destroy: (admin: boolean, type: TaxonomyKind, id: number, version: number) =>
    apiClient<void>(`${taxonomyEndpoint(admin, type)}/${id}`, { ...options, method: 'DELETE', body: JSON.stringify({ version }) }),
};
