import apiClient from "@/lib/api-client";
import { createTaxonomyService, type TaxonomyOwnerSearch } from "./taxonomyService";

const base = "/v1/admin/catalog";

export const adminTaxonomyService = createTaxonomyService(base);
export const findTaxonomyDesigners: TaxonomyOwnerSearch = (query, signal) =>
  apiClient(`${base}/taxonomy-designers?${query}`, { requiresAuth: true, cache: "no-store", signal });
