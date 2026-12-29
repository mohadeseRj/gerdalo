import type { TaxonomyLink } from '@/types/taxonomy';
import apiClient from '@/lib/api-client';
import type { Product } from './productService';

export type Topic = { id: number; name: string };
export type DesignModel = {
  slug: string; name: string; category: { slug: string; name: string } | null; photo: string | null; preview: string | null;
  variant_id: number | null; picked: boolean; available: boolean; version: number;
  price: number | null; design_price: number | null;
  colors: { label: string; swatch: string }[]; sizes: string[]; specifications: { name: string; value: string }[];
};
export type DesignPage = { id: number; slug: string; name: string; ready: Product[] } & ({ available: false } | {
  available: true; description: string | null; tags: string[]; collections: TaxonomyLink[]; topics: { style?: Topic; topic?: Topic };
  designer: { name: string; slug: string; avatar: string | null; description: string } | null;
  image: string; models: DesignModel[]; start_price: number | null; removed: string[]; supports_designer: boolean;
  same_designer: Product[]; similar: Product[];
});

/** A gallery design as the editor offers it for one raw product. */
export type EditorDesign = {
  id: number; work: number; slug: string; name: string; image: string; width: number; height: number;
  topics: { style?: Topic; topic?: Topic }; price: number | null;
  layout: { x: number; y: number; width: number; height: number };
};

export const editorDesigns = (model: string, locale: string, signal?: AbortSignal) =>
  apiClient<EditorDesign[]>(`/v1/editor/${encodeURIComponent(model)}/designs?locale=${locale}`,
    { publicRequest: true, disable401Redirect: true, cache: 'no-store', signal });
