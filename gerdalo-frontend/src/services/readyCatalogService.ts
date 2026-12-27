import apiClient from '@/lib/api-client';
import type { AdminLanguage, VariantChoice } from './catalogAdminService';
import type { AttributeValue } from './catalogAttributesService';
import { designBlob } from './designerWorkflowService';
import type { RawFile, RawStatus, RawText } from './rawCatalogService';
import type { DesignStatus } from './catalogDesignService';

export type Placement = { x: number; y: number; width: number; height: number };
export type ReadyDesign = {
  id: number; design_id: number; designer_id: number; original_name: string;
  review_status: Exclude<DesignStatus, 'pending_review'> | null; review_share_toman?: number | null;
};
export type ReadyVariant = { id: number; color_key: string | null; size_key: string | null; values: string[]; price_toman: number; stock: number; estimate?: { unit: number; design: number | null } };
export type ReadySource = {
  category_id: number; variants: ReadyVariant[]; photos: Record<string, RawFile>; designs: ReadyDesign[];
  designers: { id: number; name: string }[]; colors: VariantChoice[]; sizes: VariantChoice[];
  share_min_toman: number; share_max_toman: number; attributes: AttributeValue[];
};
export type ReadyDraft = {
  version?: number;
  raw_id: number | null;
  design: ReadyDesign | null;
  variant_ids: number[];
  placement: Placement;
  share_toman: number;
  discount_percent: number;
  discount_starts_at: string;
  discount_ends_at: string;
  status: RawStatus;
  cover_color: string | null;
  overrides: { color_key: string | null; file: RawFile }[];
  translations: Record<string, RawText>;
  attributes: AttributeValue[];
};
export type ReadyFormData = {
  item: (Omit<ReadyDraft, 'discount_starts_at' | 'discount_ends_at'> & {
    id: number; seo: Record<string, RawText>; discount_starts_at: string | null; discount_ends_at: string | null;
  }) | null;
  languages: AdminLanguage[];
  models: { id: number; name: string }[];
};
const base = '/v1/admin/catalog/ready-products';
const auth = { requiresAuth: true, cache: 'no-store' } as const;
const designEndpoint = (design: ReadyDesign) => `/v1/admin/designs/${design.design_id}/versions/${design.id}`;

export const readyCatalogService = {
  form: (id: number | null, signal: AbortSignal) => apiClient<ReadyFormData>(base + (id === null ? '/form' : '/' + id), { ...auth, signal }),
  source: (id: number, signal: AbortSignal) => apiClient<ReadySource>(base + '/source/' + id, { ...auth, signal }),
  preview: (design: ReadyDesign, signal: AbortSignal) => designBlob(designEndpoint(design) + '/preview', signal),
  uploadDesign: (id: number, designerId: number, file: File) => {
    const body = new FormData();
    body.append('designer_id', String(designerId));
    body.append('file', file);
    return apiClient<ReadyDesign>(base + '/source/' + id + '/design', { ...auth, method: 'POST', body });
  },
  save: (id: number | null, draft: ReadyDraft) => apiClient<{ id: number; version: number; status: RawStatus }>(
    id === null ? base : base + '/' + id, {
      ...auth, method: id === null ? 'POST' : 'PUT',
      body: JSON.stringify({
        ...draft, design: undefined, design_version_id: draft.design?.id,
        discount_starts_at: draft.discount_percent && draft.discount_starts_at ? new Date(draft.discount_starts_at).toISOString() : null,
        discount_ends_at: draft.discount_percent && draft.discount_ends_at ? new Date(draft.discount_ends_at).toISOString() : null,
        overrides: draft.overrides.map(entry => ({ color_key: entry.color_key, media_id: entry.file.id })),
        translations: Object.fromEntries(Object.entries(draft.translations).map(([code, value]) => [code, {
          name: value.name, description: value.description, seo_title: value.seo_title, seo_description: value.seo_description,
        }])),
      }),
    },
  ),
};
