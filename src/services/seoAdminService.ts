/**
 * Admin SEO API – api/{lang}/v1/website/seo
 * Requires JWT + website_editor.
 */
import apiClient from "@/lib/api-client";
import type {
  SEOStaticPage,
  SEOStaticPageUpdate,
  SEOPattern,
  SEOPatternUpdate,
  SEOOverride,
  SEOOverrideUpdate,
  SEOSettings,
  SEORedirect,
  SEORedirectUpdate,
} from "@/types/seo";

const BASE = (locale: string) => `/${locale}/v1/website/seo`;

interface ApiResponse<T> {
  success: boolean;
  code?: string;
  message?: string;
  data: T;
}

export const seoAdminService = {
  /** List static pages SEO. */
  async listPages(locale: string): Promise<{ pages: SEOStaticPage[] }> {
    const res = await apiClient<ApiResponse<{ pages: SEOStaticPage[] }>>(`${BASE(locale)}/pages`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Get one static page SEO. */
  async getPage(locale: string, slug: string): Promise<SEOStaticPage> {
    const res = await apiClient<ApiResponse<SEOStaticPage>>(`${BASE(locale)}/pages/${slug}`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Update static page SEO. */
  async updatePage(locale: string, slug: string, data: SEOStaticPageUpdate): Promise<SEOStaticPage> {
    const res = await apiClient<ApiResponse<SEOStaticPage>>(`${BASE(locale)}/pages/${slug}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return res.data;
  },

  /** List patterns (blog_category, blog_post). */
  async listPatterns(locale: string): Promise<{ patterns: SEOPattern[] }> {
    const res = await apiClient<ApiResponse<{ patterns: SEOPattern[] }>>(`${BASE(locale)}/patterns`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Get one pattern. */
  async getPattern(locale: string, type: "blog_category" | "blog_post"): Promise<SEOPattern> {
    const res = await apiClient<ApiResponse<SEOPattern>>(`${BASE(locale)}/patterns/${type}`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Update pattern. */
  async updatePattern(
    locale: string,
    type: "blog_category" | "blog_post",
    data: SEOPatternUpdate
  ): Promise<SEOPattern> {
    const res = await apiClient<ApiResponse<SEOPattern>>(`${BASE(locale)}/patterns/${type}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return res.data;
  },

  /** Get override for entity (or follows pattern). */
  async getOverride(
    locale: string,
    entityType: "blog_category" | "blog_post",
    entityId: number
  ): Promise<{ override: SEOOverride | null; follows_pattern: boolean }> {
    const res = await apiClient<
      ApiResponse<{ override: SEOOverride | null; follows_pattern: boolean }>
    >(`${BASE(locale)}/overrides/${entityType}/${entityId}`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Create or update override. */
  async upsertOverride(
    locale: string,
    entityType: "blog_category" | "blog_post",
    entityId: number,
    data: SEOOverrideUpdate
  ): Promise<SEOOverride> {
    const res = await apiClient<ApiResponse<SEOOverride | { override: SEOOverride }>>(
      `${BASE(locale)}/overrides/${entityType}/${entityId}`,
      {
        method: "PUT",
        body: JSON.stringify(data),
        requiresAuth: true,
      }
    );
    const raw = res.data;
    return (raw as { override?: SEOOverride }).override ?? (raw as SEOOverride);
  },

  /** Delete override (revert to pattern). */
  async deleteOverride(
    locale: string,
    entityType: "blog_category" | "blog_post",
    entityId: number
  ): Promise<void> {
    await apiClient(`${BASE(locale)}/overrides/${entityType}/${entityId}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  /** Get global SEO settings. */
  async getSettings(locale: string): Promise<SEOSettings> {
    const res = await apiClient<ApiResponse<SEOSettings>>(`${BASE(locale)}/settings`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Update global SEO settings. */
  async updateSettings(locale: string, data: Partial<SEOSettings>): Promise<SEOSettings> {
    const res = await apiClient<ApiResponse<SEOSettings>>(`${BASE(locale)}/settings`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return res.data;
  },

  async uploadFavicon(locale: string, file: File): Promise<{ favicon: SEOSettings["favicon"] }> {
    const form = new FormData();
    form.append("favicon", file);
    const res = await apiClient<ApiResponse<{ favicon: SEOSettings["favicon"] }>>(`${BASE(locale)}/settings/favicon`, {
      method: "POST",
      body: form,
      requiresAuth: true,
    });
    return res.data;
  },

  async deleteFavicon(locale: string): Promise<void> {
    await apiClient(`${BASE(locale)}/settings/favicon`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  /** List redirects. */
  async listRedirects(locale: string): Promise<SEORedirect[]> {
    const res = await apiClient<ApiResponse<{ redirects: SEORedirect[] }>>(`${BASE(locale)}/redirects`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data.redirects;
  },

  /** Get one redirect. */
  async getRedirect(locale: string, id: number): Promise<SEORedirect> {
    const res = await apiClient<ApiResponse<SEORedirect>>(`${BASE(locale)}/redirects/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
    return res.data;
  },

  /** Create redirect. */
  async createRedirect(locale: string, data: SEORedirectUpdate): Promise<SEORedirect> {
    const res = await apiClient<ApiResponse<SEORedirect>>(`${BASE(locale)}/redirects`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return res.data;
  },

  /** Update redirect. */
  async updateRedirect(locale: string, id: number, data: SEORedirectUpdate): Promise<SEORedirect> {
    const res = await apiClient<ApiResponse<SEORedirect>>(`${BASE(locale)}/redirects/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
    return res.data;
  },

  /** Delete redirect. */
  async deleteRedirect(locale: string, id: number): Promise<void> {
    await apiClient(`${BASE(locale)}/redirects/${id}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },
};
