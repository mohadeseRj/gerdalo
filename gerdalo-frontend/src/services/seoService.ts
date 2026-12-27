/**
 * Public SEO API – api/{lang}/v1/seo
 * No authentication. Used for metadata and redirects.
 */
import apiClient from "@/lib/api-client";
import type { SEOPageData, SEOSettings, SEORedirect } from "@/types/seo";

const BASE = (locale: string) => `/${locale}/v1/seo`;

interface ApiResponse<T> {
  success: boolean;
  code?: string;
  message?: string;
  data: T;
}

export type SEOPageKey =
  | "homepage"
  | "about"
  | "contact"
  | "blog-parent"
  | "blog-category"
  | "blog-post"
  | "author"
  | "sign-in"
  | "forgot-password"
  | "reset-password"
  | "confirm-email";

/** Auth pages must stay out of search indexes (and must not be advertised via robots Disallow). */
export const NON_INDEXABLE_SEO_PAGES: ReadonlySet<SEOPageKey> = new Set([
  "sign-in",
  "forgot-password",
  "reset-password",
  "confirm-email",
]);

export const seoService = {
  /**
   * Get SEO data for a page.
   * For static pages only pass page. For blog-category/blog-post also pass slug or id.
   */
  async getPageSEO(
    locale: string,
    page: SEOPageKey,
    options?: { slug?: string; id?: number }
  ): Promise<SEOPageData | null> {
    const params = new URLSearchParams({ page });
    if (options?.slug) params.set("slug", options.slug);
    if (options?.id != null) params.set("id", String(options.id));
    try {
      const res = await apiClient<ApiResponse<SEOPageData>>(`${BASE(locale)}?${params.toString()}`, {
        method: "GET",
        publicRequest: true,
      });
      return res.data;
    } catch {
      return null;
    }
  },

  /** Get global SEO settings only. */
  async getSettings(locale: string): Promise<SEOSettings | null> {
    try {
      const res = await apiClient<ApiResponse<SEOSettings>>(`${BASE(locale)}/settings`, {
        method: "GET",
        publicRequest: true,
      });
      return res.data;
    } catch {
      return null;
    }
  },

  /** Get redirects list (for middleware). */
  async getRedirects(locale: string): Promise<SEORedirect[]> {
    try {
      const res = await apiClient<ApiResponse<{ redirects: SEORedirect[] }>>(`${BASE(locale)}/redirects`, {
        method: "GET",
      });
      return res.data.redirects ?? [];
    } catch {
      return [];
    }
  },
};
