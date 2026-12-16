import apiClient from '@/lib/api-client';
import { productApiPath } from '@/lib/product-locale';
import type { Paged } from '@/services/designerWorkflowService';
import type { TaxonomyProduct } from '@/services/taxonomyService';

export const filterSections = ['products', 'collections', 'designer_collections', 'designer_tags'] as const;
export type FilterSection = typeof filterSections[number];
export const filterSources = ['category_id', 'type', 'color', 'size', 'model', 'availability', 'custom'] as const;
export type FilterSource = typeof filterSources[number];
export type FilterLabels = Partial<Record<'fa' | 'en', string | null>>;
export type FilterOption = { key: string; labels: FilterLabels; product_ids: number[] };
export type FilterDefinition = {
  key: string;
  source: FilterSource;
  labels: FilterLabels;
  sections: FilterSection[];
  options: FilterOption[];
  color_keys?: string[];
};
export type PaletteColor = { key: string; labels: Record<'fa' | 'en', string>; swatch: string };
export type FilterSettings = {
  version: number;
  filters: FilterDefinition[];
  products: Record<number, string>;
  color_palette: PaletteColor[];
};
export type PublicFilter = {
  key: string;
  source: FilterSource | 'manual' | 'variant_color' | 'variant_size';
  label: string;
  control: 'select' | 'text' | 'swatches' | 'checkboxes' | 'range';
  options: { value: string; label: string; swatch?: string | null; count?: number }[];
  scope?: 'general' | 'category';
  range?: { min: string; max: string } | null;
  unit?: string | null;
  selected_label?: string | null;
};
export type FilterValues = Record<string, string | string[]>;

const base = '/v1/admin/catalog/filters';
const admin = { requiresAuth: true, cache: 'no-store' } as const;

export const catalogFilterService = {
  read: (signal: AbortSignal) => apiClient<FilterSettings>(base, { ...admin, signal }),
  save: (version: number, filters: FilterDefinition[]) =>
    apiClient<FilterSettings>(base, { ...admin, method: 'PUT', body: JSON.stringify({ version, filters }) }),
  products: (query: URLSearchParams, signal: AbortSignal) =>
    apiClient<Paged<TaxonomyProduct>>(`${base}/products?${query}`, { ...admin, signal }),
  public: (section: FilterSection, locale: string, signal?: AbortSignal) =>
    apiClient<PublicFilter[]>(productApiPath('catalog-filters', locale, new URLSearchParams({ section })), {
      signal, cache: 'no-store', disable401Redirect: true,
    }),
};

export function filterParams(values: FilterValues): URLSearchParams {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (Array.isArray(value)) {
      for (const selected of value) {
        if (selected.trim()) params.append(`filters[${key}][]`, selected.trim());
      }
    } else if (value.trim()) {
      params.set(`filters[${key}]`, value.trim());
    }
  }
  return params;
}

export function filterValues(params: Record<string, string | string[] | undefined>): FilterValues {
  return Object.fromEntries(Object.entries(params).flatMap(([name, value]) => {
    const match = /^filters\[([a-z][a-z0-9_-]{0,47})\](\[\])?$/.exec(name);
    if (!match) return [];
    const [, key, list] = match;
    if (list) {
      const selected = (Array.isArray(value) ? value : [value]).filter(
        (item): item is string => typeof item === 'string' && item.length <= 255 && Boolean(item.trim()),
      );
      return [[key, selected]];
    }
    return typeof value === 'string' && value.length <= 255 ? [[key, value]] : [];
  }).slice(0, 20));
}
