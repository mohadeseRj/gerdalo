import "server-only";
import type { Category, Product } from "@/services/productService";
import type { Blog } from "@/types/blog";
import type { DirectoryContent, FeaturedDesign, HomeContent } from "@/lib/site-content";

export type HomepageData = {
  categories: Category[] | null;
  products: Product[] | null;
  posts: Pick<Blog, "id" | "slug" | "title" | "published_at" | "photo">[] | null;
};

async function get<T>(path: string, token?: string): Promise<T | null> {
  const base = process.env.PRODUCT_API_URL || process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
  try {
    const response = await fetch(base.replace(/\/$/, "") + path, {
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    });
    return response.ok ? await response.json() : null;
  } catch {
    return null;
  }
}

const query = (locale: string) => "?" + new URLSearchParams({ locale });

export const getHomepage = (locale: string) => get<HomepageData>("/v1/home" + query(locale));
export const getFeaturedDesigns = (locale: string) => get<FeaturedDesign[]>("/v1/home-designs" + query(locale));
export const getHomeContent = (locale: string) => get<HomeContent>("/v1/site-content/home" + query(locale));
/** Draft preview; the API only answers for an admin token. */
export const getDirectoryPreview = (locale: string, token: string) =>
  get<DirectoryContent>("/v1/website/site-content/designers/preview" + query(locale), token);

export const getHomePreview = (locale: string, token: string) =>
  get<HomeContent>("/v1/website/site-content/home/preview" + query(locale), token);
