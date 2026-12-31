import "server-only";
import { productApiPath } from "@/lib/product-locale";
import { hubProductParams } from "@/lib/products-hub";
import type { Category, ListingPage, Product, ProductPage } from "@/services/productService";

async function getCatalogData<T>(path: string, locale: string, params?: URLSearchParams): Promise<T | null> {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}${productApiPath(path, locale, params)}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

export function getHubCategories(locale: string, page = "1", id?: string) {
  return getCatalogData<{ data: Category[]; last_page: number }>("categories", locale, new URLSearchParams({ page, ...(id ? { id } : {}) }));
}

export async function getHubProducts(locale: string, params = hubProductParams()): Promise<Product[] | null> {
  const result = await getCatalogData<ProductPage>("products", locale, params);
  return result?.data ?? null;
}

export function getCatalogListing(locale: string, query: URLSearchParams) {
  return getCatalogData<ListingPage>("catalog-listing", locale, query);
}
