import apiClient from "@/lib/api-client";
import type { DesignVersion, ProductDetail, ProductSummary, TypePolicy } from "./designerWorkflowService";

export { typePolicyFields } from "./designerWorkflowService";

export const adminDesignersEndpoint = "/v1/admin/designers";
export const typePoliciesEndpoint = "/v1/admin/designer-product-types";
export type TypePolicies = { data: { product_type: string; settings: TypePolicy | null }[]; defaults: { max_pixels: number; max_bytes: number } };

export const reviewEndpoint = "/v1/admin/designer-products";
export type AdminReviewSummary = ProductSummary & { designer: { id: number; name: string } };
export type AdminReviewDetail = ProductDetail & AdminReviewSummary & {
  publication_status: "draft" | "published" | "inactive";
  variants: { id: number; sku: string; base_price_toman: number; designer_share_toman: number | null; original_price: number; unit_price: number; price_ready?: boolean }[];
};

export const designerTransitions = {
  pending_review: ["approve", "repair", "reject", "block"],
  approved: ["disable"],
  rejected: ["block"],
  needs_correction: ["block"],
  blocked: [],
  disabled: ["enable"],
} as const;

export function adminDesignFileEndpoint(version: DesignVersion) {
  return `/v1/admin/designs/${version.design_id}/versions/${version.id}`;
}

export function updateTypePolicy(type: string, value: Record<string, number>) {
  return apiClient<{ data: TypePolicy }>(`${typePoliciesEndpoint}/${encodeURIComponent(type)}`, {
    method: "PUT", requiresAuth: true, body: JSON.stringify(value),
  });
}
