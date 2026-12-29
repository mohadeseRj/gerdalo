import apiClient from "@/lib/api-client";
import { createTaxonomyService, type TaxonomyOwnerSearch } from "./taxonomyService";

const base = "/v1/admin/catalog";

export const adminTaxonomyService = createTaxonomyService(base);
export const findTaxonomyDesigners: TaxonomyOwnerSearch = (query, signal) =>
  apiClient(`${base}/taxonomy-designers?${query}`, { requiresAuth: true, cache: "no-store", signal });

const options = { requiresAuth: true, cache: "no-store" } as const;
export const collectionSettings = {
  limit: () => apiClient<{ data: { limit: number } }>(`${base}/collection-settings`, options),
  saveLimit: (limit: number) => apiClient<{ data: { limit: number } }>(`${base}/collection-settings`,
    { ...options, method: "PUT", body: JSON.stringify({ limit }) }),
  order: (ids: number[]) => apiClient<void>(`${base}/collection-order`, { ...options, method: "PUT", body: JSON.stringify({ ids }) }),
};
