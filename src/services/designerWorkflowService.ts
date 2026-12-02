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

export function updateTypePolicy(type: string, value: Record<string, number>) {
  return apiClient<{ data: TypePolicy }>(`${typePoliciesEndpoint}/${encodeURIComponent(type)}`, {
    method: "PUT", requiresAuth: true, body: JSON.stringify(value),
  });
}
