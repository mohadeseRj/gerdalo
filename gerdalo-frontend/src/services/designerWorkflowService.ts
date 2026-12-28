import apiClient, { ApiError } from "@/lib/api-client";
import authService from "@/services/auth.service";
import { designerEndpoint } from "@/services/designerService";
import type { AttributeValue } from "@/services/catalogAttributesService";

export const typePolicyFields = ["min_width", "min_height", "max_pixels", "max_bytes", "share_min_toman", "share_max_toman"] as const;
export type TypePolicy = Record<typeof typePolicyFields[number], number> & { product_type: string; version: number };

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
  review_status?: "draft" | "approved" | "rejected" | "inactive" | null;
  review_reason?: string | null;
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
  design_factor?: number; factor_limit?: number;
  design: DesignVersion | null; model_ids: number[]; models: { id: number; name: string }[]; share_toman: number | null;
  translations: Partial<Record<"fa" | "en", { name?: string; description?: string; slug?: string; status?: string }>>;
  collection_ids?: number[]; tag_ids?: number[];
  category_id?: number | null; attributes?: AttributeValue[];
};
export type ModelOption = {
  id: number; name: string; price_ready?: boolean;
  variants: { id: number; name: string; base_price_toman: number; estimate?: { unit: number; design: number | null } }[];
};
export type ProductForm = {
  design_factor?: number;
  product_type: string; design_version_id: number | null; share_toman: number | null; model_ids: number[];
  translations: Record<"fa" | "en", { name: string; description: string }>;
  collection_ids: number[]; tag_ids: number[];
  attributes?: AttributeValue[];
};

export function designerAttributePath(product: ProductDetail | undefined, type: string, modelIds: number[]) {
  if (!product && !type) return null;
  const query = new URLSearchParams(product ? { product_id: String(product.id) } : { product_type: type });
  if (!product) for (const id of modelIds) query.append("model_ids[]", String(id));
  return `${designerEndpoint}/product-attributes?${query}`;
}
export type Paged<T> = { data: T[]; current_page: number; last_page: number; total: number };

export function getDesignerProducts(page: number, status: ReviewState | "", signal: AbortSignal) {
  const query = new URLSearchParams({ page: String(page), ...(status && { status }) });
  return apiClient<Paged<ProductSummary>>(`${productsEndpoint}?${query}`, { requiresAuth: true, signal });
}

export function deleteDesignerProduct(product: ProductSummary) {
  return apiClient(`${productsEndpoint}/${product.id}`, {
    method: "DELETE", requiresAuth: true, body: JSON.stringify({ version: product.version }),
  });
}

export function getDesignerProduct(id: string) {
  return apiClient<{ data: ProductDetail }>(`${productsEndpoint}/${id}`, { requiresAuth: true, cache: "no-store" });
}
export function getTypePolicies(signal: AbortSignal) {
  return apiClient<{ data: TypePolicy[] }>(designerEndpoint + "/product-types", { requiresAuth: true, signal });
}

export function getProductOptions(productType: string, signal: AbortSignal, factor = 100) {
  const query = new URLSearchParams({ product_type: productType, design_factor: String(factor) });
  return apiClient<{ data: ModelOption[] }>(designerEndpoint + "/product-models?" + query, { requiresAuth: true, signal });
}

export function saveDesignerProduct(form: ProductForm, product?: ProductDetail) {
  const { product_type, ...fields } = form;
  return apiClient<{ data: ProductDetail }>(product ? `${productsEndpoint}/${product.id}` : productsEndpoint, {
    method: product ? "PUT" : "POST", requiresAuth: true,
    body: JSON.stringify(product ? { ...fields, version: product.version } : { ...fields, product_type }),
  });
}

export function saveDesignerProductTaxonomies(form: ProductForm, product: ProductDetail) {
  return apiClient<{ data: ProductDetail }>(`${productsEndpoint}/${product.id}/taxonomies`, {
    method: "PUT", requiresAuth: true,
    body: JSON.stringify({ version: product.version, collection_ids: form.collection_ids, tag_ids: form.tag_ids }),
  });
}

export function submitDesignerProduct(product: ProductDetail) {
  return apiClient<{ data: ProductDetail }>(`${productsEndpoint}/${product.id}/submit`, {
    method: "POST", requiresAuth: true, body: JSON.stringify({ version: product.version }),
  });
}

const apiOrigin = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

export function designFileEndpoint(version: DesignVersion) {
  return `${designsEndpoint}/${version.design_id}/versions/${version.id}`;
}

export async function submitDesign(version: DesignVersion) {
  const { data } = await apiClient<{ data: DesignVersion }>(designFileEndpoint(version) + "/submit", { requiresAuth: true, method: "POST" });
  return data;
}

export async function designBlob(endpoint: string, signal?: AbortSignal) {
  const token = authService.getToken();
  const response = await fetch(apiOrigin + endpoint, {
    cache: "no-store", signal, headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, "Design file request failed.");
  return response.blob();
}

export function uploadDesign(file: File, productType: string, design: number | null, onProgress: (progress: number) => void, signal: AbortSignal, submitForReview = true, endpoint = designsEndpoint) {
  return new Promise<DesignVersion>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const payload = new FormData();
    payload.append("file", file);
    if (!submitForReview) payload.append("submit_for_review", "0");
    if (!design) payload.append("product_type", productType);
    request.open("POST", apiOrigin + (design ? `${endpoint}/${design}/versions` : endpoint));
    request.responseType = "json";
    request.setRequestHeader("Accept", "application/json");
    const token = authService.getToken();
    if (token) request.setRequestHeader("Authorization", `Bearer ${token}`);
    const abort = () => request.abort();
    signal.addEventListener("abort", abort, { once: true });
    request.onloadend = () => signal.removeEventListener("abort", abort);
    request.upload.onprogress = event => {
      if (event.lengthComputable) onProgress(Math.round(event.loaded / event.total * 100));
    };
    request.onload = () => {
      const { data, errors, message } = request.response ?? {};
      if (request.status === 201 && data) resolve(data);
      else reject(new ApiError(request.status, message ?? "Design upload failed.", errors));
    };
    request.onerror = () => reject(new ApiError(0, "Design upload failed."));
    request.onabort = () => reject(new DOMException("Upload cancelled.", "AbortError"));
    request.send(payload);
  });
}
