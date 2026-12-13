import "server-only";
import type { Category, Product } from "@/services/productService";
import type { Blog } from "@/types/blog";

export type HomepageData = {
  categories: Category[];
  products: Product[];
  posts: Pick<Blog, "id" | "slug" | "title" | "published_at" | "photo">[];
};

const emptyHomepage: HomepageData = { categories: [], products: [], posts: [] };

export async function getHomepage(locale: string): Promise<HomepageData> {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
  const query = new URLSearchParams({ locale });
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}/v1/home?${query}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json" },
    });
    return response.ok ? await response.json() : emptyHomepage;
  } catch {
    return emptyHomepage;
  }
}
