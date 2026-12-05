import apiClient from "@/lib/api-client";
import { productApiPath } from "@/lib/product-locale";
import type { DirectoryQuery } from "@/lib/designer-directory-query";

export type DesignerCard = {
  slug: string;
  name: string;
  avatar_url: string | null;
  bio_summary: string | null;
  products_count: number;
};

type DesignerPage = {
  data: DesignerCard[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export function getDesignerDirectory(locale: string, query: DirectoryQuery) {
  return apiClient<DesignerPage>(
    productApiPath("designers", locale, new URLSearchParams({ q: query.q, sort: query.sort, page: String(query.page) })),
    { cache: "no-store", disable401Redirect: true, signal: AbortSignal.timeout(8000) },
  );
}
