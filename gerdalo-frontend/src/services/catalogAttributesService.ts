import apiClient from '@/lib/api-client';

export type FilterLabels = Record<string, string | null>;
export type FilterKind = 'multi_select' | 'numeric_range' | 'boolean' | 'color';
export type FilterOption = { id?: number; labels: FilterLabels };
export type FilterDraft = { kind: FilterKind; labels: FilterLabels; unit_code?: string | null; options: FilterOption[] };
export type AttributeFilter = Omit<FilterDraft, 'options'> & {
  id: number;
  source: 'manual' | 'variant_color' | 'variant_size';
  options: (FilterOption & { id: number })[];
};
export type CategoryFilterEntry = { id: number } | { definition: FilterDraft };
export type AttributeValue = { filter_id: number; value: number[] | string | boolean | null };
export type FilterLibrary = { available: boolean; version: number | null; filters: AttributeFilter[]; filter_ids: number[] };

const catalog = '/v1/admin/catalog';
const auth = { requiresAuth: true, cache: 'no-store' } as const;

export const catalogAttributesService = {
  library: (signal: AbortSignal, categoryId?: number) => apiClient<FilterLibrary>(
    categoryId === undefined ? `${catalog}/filter-library` : `${catalog}/categories/${categoryId}/filters`,
    { ...auth, signal },
  ),
  save: (version: number, definition: FilterDraft, id?: number) => apiClient<FilterLibrary>(
    id === undefined ? `${catalog}/filter-library` : `${catalog}/filter-library/${id}`,
    { ...auth, method: id === undefined ? 'POST' : 'PUT', body: JSON.stringify({ version, definition }) },
  ),
  fields: async (path: string, signal: AbortSignal) => {
    const result = await apiClient<{ fields: AttributeFilter[] } | { data: { fields: AttributeFilter[] } }>(path, { ...auth, signal });
    return 'data' in result ? result.data.fields : result.fields;
  },
};

export const categoryAttributePath = (categoryId: number) => `${catalog}/categories/${categoryId}/attribute-fields`;

export function filterLabel(labels: FilterLabels, locale: string) {
  return labels[locale] || labels.fa || labels.en || Object.values(labels).find(Boolean) || '';
}

export function orderedItem<T>(items: T[], index: number, offset: number) {
  const next = [...items];
  const destination = index + offset;
  [next[index], next[destination]] = [next[destination], next[index]];
  return next;
}

export function scopedAttributes(changes: AttributeValue[] | undefined, fields: AttributeFilter[]) {
  const allowed = new Set(fields.map(field => field.id));
  const values = changes?.filter(change => allowed.has(change.filter_id));
  return values?.length ? values : undefined;
}
