import apiClient from "@/lib/api-client";
import { productApiPath } from "@/lib/product-locale";
import type { DesignerQuery, DesignerTab, DirectoryQuery } from "@/lib/designer-directory-query";
import type { Product } from "@/services/productService";

export type DesignerCard = {
  slug: string;
  name: string;
  avatar_url: string | null;
  specialties: string[];
  designs_count: number;
  products_count: number;
  samples: string[];
};

type DesignerPage = {
  data: DesignerCard[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
  specialties: string[];
};

export type PublicDesigner = {
  profile: {
    id: number; slug: string; name: string; description: string | null; avatar: { url: string | null } | null;
    links: string[]; specialties: string[];
  };
  locales: Record<string, string>;
  totals: { products: number; designs: number };
  counts: Record<DesignerTab, number>;
  tag: string | null;
  collections: { name: string; path: string; products_count: number; image_url: string | null }[];
  seo: { title: string; description: string | null; image: string | null; indexable: boolean };
};

export type DesignerWorks = {
  data: Product[];
  total: number;
  current_page: number;
  last_page: number;
  categories: { value: string; label: string; count: number }[];
};

const options = () => ({ cache: "no-store" as const, disable401Redirect: true, signal: AbortSignal.timeout(8000) });

export function getDesignerDirectory(locale: string, query: DirectoryQuery) {
  const params = new URLSearchParams({ q: query.q, sort: query.sort, specialty: query.specialty.join(","), page: String(query.page) });
  return apiClient<DesignerPage>(productApiPath("designers", locale, params), options());
}

/** A renamed designer answers with the current address instead of the page. */
export async function getPublicDesigner(locale: string, slug: string, tag = "") {
  const params = new URLSearchParams(tag ? { tag } : {});
  const { data } = await apiClient<{ data: PublicDesigner | { redirect: string } }>(
    productApiPath(`designers/${encodeURIComponent(slug)}`, locale, params), options());
  return data;
}

export async function getDesignerWorks(locale: string, slug: string, tab: "products" | "designs", query: DesignerQuery) {
  const params = new URLSearchParams({
    tab, sort: query.sort, category: query.category, tag: query.tag, page: String(query.page),
  });
  const { data } = await apiClient<{ data: DesignerWorks }>(
    productApiPath(`designers/${encodeURIComponent(slug)}/works`, locale, params), options());
  return data;
}

export async function getDesignerAddresses(locale: string) {
  const { data } = await apiClient<{ data: string[] }>(productApiPath("designers-sitemap", locale), options());
  return data;
}
