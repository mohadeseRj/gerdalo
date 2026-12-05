/**
 * Public Blog API – api/{lang}/v1/blog
 * No authentication. Only published blogs are returned.
 */
import apiClient from "@/lib/api-client";
import type {
  BlogListResponse,
  BlogSingleResponse,
  BlogCategoriesListResponse,
  BlogTagsListResponse,
  BlogListParams,
  BlogCategoriesListParams,
  BlogTagsListParams,
} from "@/types/blog";

const BASE = (locale: string) => `/${locale}/v1/blog`;

function buildQueryString(params: Record<string, string | number | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

export const blogService = {
  /**
   * List published blogs with optional filters and pagination.
   */
  async list(
    locale: string,
    params?: BlogListParams & { indexable?: boolean },
    fetchOpts?: { signal?: AbortSignal }
  ): Promise<BlogListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.indexable) query.indexable = 1;
    if (params?.search) query.search = params.search;
    if (params?.category_id != null) query.category_id = params.category_id;
    if (params?.tag_ids?.length) query.tag_ids = params.tag_ids.join(",");
    const endpoint = `${BASE(locale)}${buildQueryString(query)}`;
    return apiClient<BlogListResponse>(endpoint, { method: "GET", ...(params?.indexable && { cache: "no-store" }), ...fetchOpts });
  },

  /**
   * Get one published blog by numeric ID or slug. Returns 404 if not found or not published.
   */
  async getBySlugOrId(locale: string, slugOrId: string | number): Promise<BlogSingleResponse> {
    const endpoint = `${BASE(locale)}/${encodeURIComponent(String(slugOrId))}`;
    return apiClient<BlogSingleResponse>(endpoint, { method: "GET" });
  },

  /**
   * List blog categories (paginated).
   */
  async listCategories(
    locale: string,
    params?: BlogCategoriesListParams
  ): Promise<BlogCategoriesListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    const endpoint = `${BASE(locale)}/categories${buildQueryString(query)}`;
    return apiClient<BlogCategoriesListResponse>(endpoint, { method: "GET" });
  },

  /**
   * List blog tags (paginated).
   */
  async listTags(
    locale: string,
    params?: BlogTagsListParams
  ): Promise<BlogTagsListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    const endpoint = `${BASE(locale)}/tags${buildQueryString(query)}`;
    return apiClient<BlogTagsListResponse>(endpoint, { method: "GET" });
  },
};
