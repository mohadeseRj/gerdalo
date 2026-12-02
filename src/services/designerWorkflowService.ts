import apiClient from "@/lib/api-client";
import { designerEndpoint } from "@/services/designerService";

export const typePolicyFields = ["min_width", "min_height", "max_pixels", "max_bytes", "share_min_toman", "share_max_toman"] as const;
export type TypePolicy = Record<typeof typePolicyFields[number], number> & { product_type: string; version: number };
export type TypePolicies = { data: { product_type: string; settings: TypePolicy | null }[]; defaults: { max_pixels: number; max_bytes: number } };

export const typePoliciesEndpoint = "/v1/admin/designer-product-types";
export const designsEndpoint = designerEndpoint + "/designs";
export type DesignVersion = {
  id: number;
  design_id: number;
  version: number;
  original_name: string;
  mime_type: string;
  width: number;
  height: number;
  size_bytes: number;
  created_at: string;
};
export type Design = { id: number; product_type: string; versions: DesignVersion[] };

export const productsEndpoint = designerEndpoint + "/products";
export const reviewStates = ["draft", "pending_review", "approved", "rejected"] as const;
export type ReviewState = typeof reviewStates[number];
export type ProductSummary = {
  id: number; name: string; product_type: string; review_status: ReviewState; review_reason: string | null;
  review_submitted_at: string | null; version: number;
};
export type ProductDetail = ProductSummary & {
  design: DesignVersion | null; model_ids: number[]; share_toman: number | null;
  translations: Partial<Record<"fa" | "en", { name?: string; description?: string; slug?: string; status?: string }>>;
};
export type ModelOption = {
  id: number; name: string; variants: { id: number; name: string; base_price_toman: number }[];
};
export type ProductForm = {
  product_type: string; design_version_id: number | null; share_toman: number | null; model_ids: number[];
  translations: Record<"fa" | "en", { name: string; description: string }>;
};
export type Paged<T> = { data: T[]; current_page: number; last_page: number; total: number };

export function getTypePolicies(signal: AbortSignal) {
  return apiClient<{ data: TypePolicy[] }>(designerEndpoint + "/product-types", { requiresAuth: true, signal });
}

export function getProductOptions(productType: string, signal: AbortSignal) {
  const query = new URLSearchParams({ product_type: productType });
  return apiClient<{ data: ModelOption[] }>(designerEndpoint + "/product-models?" + query, { requiresAuth: true, signal });
}

export function saveDesignerProduct(form: ProductForm, product?: ProductDetail) {
  const { product_type, ...fields } = form;
  return apiClient<{ data: ProductDetail }>(product ? `${productsEndpoint}/${product.id}` : productsEndpoint, {
    method: product ? "PUT" : "POST", requiresAuth: true,
    body: JSON.stringify(product ? { ...fields, version: product.version } : { ...fields, product_type }),
  });
}

export function submitDesignerProduct(product: ProductDetail) {
  return apiClient<{ data: ProductDetail }>(`${productsEndpoint}/${product.id}/submit`, {
    method: "POST", requiresAuth: true, body: JSON.stringify({ version: product.version }),
  });
}

export function updateTypePolicy(type: string, value: Record<string, number>) {
  return apiClient<{ data: TypePolicy }>(`${typePoliciesEndpoint}/${encodeURIComponent(type)}`, {
    method: "PUT", requiresAuth: true, body: JSON.stringify(value),
  });
}
