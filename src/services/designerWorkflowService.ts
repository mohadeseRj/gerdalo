import apiClient, { ApiError } from "@/lib/api-client";
import authService from "@/services/auth.service";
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
  review_status?: "approved" | "rejected" | null;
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
  design: DesignVersion | null; model_ids: number[]; models: { id: number; name: string }[]; share_toman: number | null;
  translations: Partial<Record<"fa" | "en", { name?: string; description?: string; slug?: string; status?: string }>>;
  collection_ids?: number[]; tag_ids?: number[];
};
export type ModelOption = {
  id: number; name: string; variants: { id: number; name: string; base_price_toman: number }[];
};
export type ProductForm = {
  product_type: string; design_version_id: number | null; share_toman: number | null; model_ids: number[];
  translations: Record<"fa" | "en", { name: string; description: string }>;
  collection_ids: number[]; tag_ids: number[];
};
export type Paged<T> = { data: T[]; current_page: number; last_page: number; total: number };
export const reviewEndpoint = "/v1/admin/designer-products";
export type AdminReviewSummary = ProductSummary & { designer: { id: number; name: string } };
export type AdminReviewDetail = ProductDetail & AdminReviewSummary & {
  publication_status: "draft" | "published" | "inactive";
  variants: { id: number; sku: string; base_price_toman: number; designer_share_toman: number | null; original_price: number; unit_price: number }[];
};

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

export function designFileEndpoint(version: DesignVersion, admin = false) {
  return `${admin ? "/v1/admin/designs" : designsEndpoint}/${version.design_id}/versions/${version.id}`;
}

export async function designBlob(endpoint: string, signal?: AbortSignal) {
  const token = authService.getToken();
  const response = await fetch(apiOrigin + endpoint, {
    cache: "no-store", signal, headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) throw new ApiError(response.status, "Design file request failed.");
  return response.blob();
}

export function uploadDesign(file: File, productType: string, design: number | null, onProgress: (progress: number) => void, signal: AbortSignal) {
  return new Promise<DesignVersion>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const payload = new FormData();
    payload.append("file", file);
    if (!design) payload.append("product_type", productType);
    request.open("POST", apiOrigin + (design ? `${designsEndpoint}/${design}/versions` : designsEndpoint));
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

export function updateTypePolicy(type: string, value: Record<string, number>) {
  return apiClient<{ data: TypePolicy }>(`${typePoliciesEndpoint}/${encodeURIComponent(type)}`, {
    method: "PUT", requiresAuth: true, body: JSON.stringify(value),
  });
}
