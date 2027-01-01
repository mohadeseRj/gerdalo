import panelMessages from "@/dictionaries/fa/panel.json";
import apiClient from '@/lib/api-client';
import type { PriceRates } from './priceService';
import type { Product } from './productService';
import { authService } from '@/services/auth.service';
import type { AdminLanguage, VariantChoices } from './catalogAdminService';
import type { AttributeValue } from './catalogAttributesService';

export type RawStatus = 'draft' | 'published' | 'inactive';
export type CategoryDefaults = { image_id?: number | null; guide_id?: number | null; size_image_id?: number | null; days?: number | null; notes?: string; specs?: string[]; sizes?: string };
export type RawCategory = { id: number; name: string; model_defaults?: CategoryDefaults };
export type RawFile = { id: number; name: string; url: string | null; size: number };
export type RawMedia = {
  color_key: string | null;
  kind: 'photo' | 'mockup' | 'model3d';
  media_id: number;
  is_default: boolean;
  file?: RawFile | null;
};
export type RawArea = {
  side?: 'front' | 'back' | 'detail';
  frame?: { x: number; y: number; width: number; height: number };
  fee_toman?: number;
  name: string;
  width_mm: number;
  height_mm: number;
  safe_margin_mm: number;
  pixel_width: number;
  pixel_height: number;
  guide_media_id: number | null;
  guide?: RawFile | null;
};
export type RawOption = { name: string; values: string[] };
export type RawCombination = {
  color_key: string | null;
  size_key: string | null;
  values: string[];
  price_toman: number;
  stock: number;
  reserved_stock?: number;
  is_active: boolean;
};
export type RawText = Partial<Record<'name' | 'description' | 'print_description' | 'seo_title' | 'seo_description', string | null>>;
export type RawDraft = {
  price_table?: PriceRates | null;
  prices?: PriceRates;
  price_revision?: number;
  price_ready?: boolean;
  specifications?: Record<string, string>;
  similar_ids?: number[];
  extra_photos?: { color_key: string; side: 'back' | 'detail' | 'sample' | 'sample2'; media_id: number; file?: RawFile | null }[];
  model_3d_id?: number | null;
  model_3d?: RawFile | null;
  version?: number;
  status: RawStatus;
  category_id: number | '';
  product_type: string | null;
  translations: Record<string, RawText>;
  color_keys: string[];
  size_keys: string[];
  options: RawOption[];
  combinations: RawCombination[];
  media: RawMedia[];
  print_areas: RawArea[];
  attributes: AttributeValue[];
};
export type RawItem = RawDraft & { id: number; slug: string; version: number; affected_products: number };
export type RawFormData = {
  draft?: RawDraft;
  models: RawCategory[];
  item: RawItem | null;
  languages: AdminLanguage[];
  categories: RawCategory[];
  product_types: string[];
  choices: VariantChoices;
  print_file_max_kb: number;
};
export type RawList = {
  items: { id: number; name: string; category_id: number; status: RawStatus; price_toman: number | null; stock: number; photo: string | null; price_ready: boolean }[];
  categories: RawCategory[];
  counts: Partial<Record<RawStatus, number>>;
  total: number;
};
export type PublicRawItem = {
  slug: string;
  variants?: { id: number; color_key: string | null; label: string; stock: number; price: number; ready: boolean; size_key?: string | null; size?: string | null; model?: string | null }[];
  specifications?: Record<string, string>;
  category_defaults?: CategoryDefaults;
  guides?: { name: string; url: string }[];
  print_training?: string | null;
  name: string;
  description: string;
  seo_title: string | null;
  seo_description: string | null;
  photo: string;
  colors: { key: string; label: string; swatch: string; photo: string | null }[];
};

const endpoint = '/v1/admin/catalog/raw-products';
const auth = { requiresAuth: true, cache: 'no-store' } as const;

export const rawCatalogService = {
  draft: (id: number | null, snapshot: RawDraft, signal: AbortSignal) =>
    apiClient(endpoint + '/draft/' + (id ?? 0), { ...auth, method: 'PUT', signal, body: JSON.stringify({ snapshot }) }),
  list: (query: URLSearchParams, signal: AbortSignal) => apiClient<RawList>(endpoint + '?' + query, { ...auth, signal }),
  form: (id: number | null, signal: AbortSignal) => apiClient<RawFormData>(endpoint + (id === null ? '/form' : '/' + id), { ...auth, signal }),
  save: (id: number | null, draft: RawDraft) => apiClient<RawItem>(id === null ? endpoint : endpoint + '/' + id, {
    ...auth, method: id === null ? 'POST' : 'PUT',
    body: JSON.stringify({
      ...draft, media: draft.media.map(({ file: _, ...entry }) => entry), print_areas: draft.print_areas.map(({ guide: _, ...area }) => area),
      extra_photos: draft.extra_photos?.map(({ file: _, ...entry }) => entry),
      combinations: draft.combinations.map(({ reserved_stock: _, ...entry }) => entry),
    }),
  }),
  library: (kind: RawMedia['kind'], q: string, page: number, signal: AbortSignal) =>
    apiClient<{ items: RawFile[]; total: number }>(endpoint + '/media?' + new URLSearchParams({ kind, q, page: String(page) }), { ...auth, signal }),
  upload: (kind: RawMedia['kind'], file: File) => {
    const body = new FormData();
    body.append('kind', kind);
    body.append('file', file);
    return apiClient<RawFile>(endpoint + '/media', { ...auth, method: 'POST', body });
  },
  download: async (file: RawFile) => {
    const base = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
    const response = await fetch(base + endpoint + '/media/' + file.id + '/file', {
      headers: { Authorization: 'Bearer ' + authService.getToken() }, cache: 'no-store',
    });
    if (!response.ok) throw new Error(panelMessages.catalogValidation.downloadFailed);
    const url = URL.createObjectURL(await response.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};

/** Everything the public raw product page shows. */
export type RawProductPage = PublicRawItem & {
  id: number;
  available_locales: string[];
  variants: NonNullable<PublicRawItem['variants']>;
  category_path: { name: string; slug: string }[];
  gallery: { color: string | null; side: 'front' | 'back' | 'detail' | 'sample'; url: string }[];
  areas: (Pick<RawArea, 'name' | 'width_mm' | 'height_mm' | 'pixel_width' | 'pixel_height' | 'frame'> & { side: 'front' | 'back' | 'detail' })[];
  specifications: { name: string; value: string }[];
  size_guide: { text: string; image: string | null } | null;
  preparation_days: number | null;
  print_description: string | null;
  upload: { formats: string[]; maxKb: number; minimum: number; warning: number };
  designs: Product[]; samples: Product[];
  similar: Product[];
};
