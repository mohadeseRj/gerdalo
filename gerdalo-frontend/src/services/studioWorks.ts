import apiClient from '@/lib/api-client';

export const studio = '/fa/v1/designer/works';
export const queue = '/v1/admin/studio-works';
export const states = ['draft', 'pending_review', 'rejected', 'approved', 'published', 'stopped'];
export type Placement = { x: number; y: number; scale: number; colors: string[]; cover: string };
export type Partner = { id: number; weight: number; accepted?: boolean };
export type Draft = {
  name: string; english?: string; description?: string; file?: number; style?: number; topic?: number; tags: string[];
  collection?: number | null;
  step: number; models: Record<number, Placement>; factor: number; custom: boolean; allowed: number[];
  rights: boolean; matches: boolean; auto: boolean; source?: number;
};
export type ResponseEstimate = { days: number; date: string };
export type Work = {
  response_estimate?: ResponseEstimate;
  id: number; name: string; revision: number; status: string; draft: Draft; partners: Partner[]; issues?: Record<number, string>;
  factor_limit: number; stop_reason?: string; submitted_at?: string; income_held_at?: string | null;
};
export type Model = {
  id: number; name: string; type: string; slug: string; colors: Record<string, string>; reason?: string; ppi?: number;
  placement?: { x: number; y: number; width: number; height: number };
  areas?: (import('@/lib/editor').Area & { safe_margin_mm: number })[];
  area?: import('@/lib/editor').Area & { safe_margin_mm: number };
  pixels?: { width: number; height: number };
  estimate?: { unit: number; design: number };
};
export type Topic = { id: number; kind: string; fa: string; en: string };
export type Options = { factor_limit?: number; models: Model[]; topics: Topic[]; partners: { id: number; name: string }[]; terms: boolean; upload_type?: string; collections?: { id: number; name: string | null }[]; response_estimate: ResponseEstimate };
export type Detail = {
  brand?: boolean;
  work: Work; products: Record<number, { product_id: number; snapshot: Draft; stopped: boolean; customizable: boolean }>;
  reviewer?: string; designer?: { first_name: string; last_name: string }; models: Model[];
  file?: { width: number; height: number; original_name: string };
};
export type List = {
  items: { data: { id: number; revision: number; name: string; status: string; reason?: string; file?: number; price?: number; count: number; slug?: string; response_estimate: ResponseEstimate | null }[];
    current_page: number; last_page: number };
  invites: (Partner & { work: number; name: string; revision: number; earnings: { model: string; amount: number }[] })[];
};
export const initial: Draft = { name: '', tags: [], step: 1, models: {}, factor: 100, custom: true, allowed: [],
  rights: false, matches: false, auto: true };
export function call<T>(path: string, body?: object, method = 'POST', signal?: AbortSignal) {
  return apiClient<T>(path, { requiresAuth: true, cache: 'no-store', signal, ...(body ? { method, body: JSON.stringify(body) } : {}) });
}
export function options(draft: Draft, id?: number, signal?: AbortSignal, endpoint = studio) {
  const params = new URLSearchParams({ factor: String(draft.factor) });
  if (id) params.set('work', String(id));
  if (draft.file) params.set('file', String(draft.file));
  for (const [key, choice] of Object.entries(draft.models)) {
    for (const field of ['x', 'y', 'scale', 'cover'] as const) params.set('models[' + key + '][' + field + ']', String(choice[field]));
    for (const color of choice.colors) params.append('models[' + key + '][colors][]', color);
  }
  return call<Options>(endpoint + '/options?' + params, undefined, 'GET', signal);
}
