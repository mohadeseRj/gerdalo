/**
 * Admin Blog API – api/{lang}/v1/website/blog
 * Requires JWT + admin. Full CRUD for blogs, categories, tags.
 */
import apiClient from "@/lib/api-client";
import type { BlogListParams, BlogCategoriesListParams, BlogTagsListParams } from "@/types/blog";
import type {
  BlogListResponse,
  BlogSingleResponse,
  BlogCategoriesListResponse,
  BlogTagsListResponse,
  BlogCategorySingleResponse,
  BlogTagSingleResponse,
  BlogUpdateRequest,
  BlogCategoryCreateUpdate,
  BlogTagCreateUpdate,
} from "@/types/blog";
import type { BlogPhoto } from "@/types/blog";

/** Response for POST .../blog/{id}/photo */
interface BlogPhotoUploadResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: { photo: BlogPhoto };
}

/** Response for POST .../blog/inline-image */
export interface BlogInlineImageUploadResponse {
  data: { url: string; id: number };
  message: string;
}

const BASE = (locale: string) => `/${locale}/v1/website/blog`;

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

export const blogAdminService = {
  /** List all blogs (admin; includes unpublished). */
  async list(locale: string, params?: BlogListParams): Promise<BlogListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    if (params?.category_id != null) query.category_id = params.category_id;
    if (params?.status) query.status = params.status;
    if (params?.tag_ids?.length) query.tag_ids = params.tag_ids.join(",");
    const endpoint = `${BASE(locale)}${buildQueryString(query)}`;
    return apiClient<BlogListResponse>(endpoint, { method: "GET", requiresAuth: true });
  },

  /** Create a new blog (admin). */
  async create(locale: string, data: BlogUpdateRequest): Promise<BlogSingleResponse> {
    return apiClient<BlogSingleResponse>(BASE(locale), {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Get one blog by ID (admin). */
  async get(locale: string, id: number): Promise<BlogSingleResponse> {
    return apiClient<BlogSingleResponse>(`${BASE(locale)}/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Update blog (partial). */
  async update(locale: string, id: number, data: BlogUpdateRequest): Promise<BlogSingleResponse> {
    return apiClient<BlogSingleResponse>(`${BASE(locale)}/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Delete blog */
  async delete(locale: string, id: number, redirect?: { redirect_to: string; redirect_code: 307 | 308 }): Promise<{ success: boolean; data: null }> {
    return apiClient<{ success: boolean; data: null }>(`${BASE(locale)}/${id}`, {
      method: "DELETE",
      body: redirect ? JSON.stringify(redirect) : undefined,
      requiresAuth: true,
    });
  },

  productOptions(locale: string, params: URLSearchParams, signal?: AbortSignal) {
    return apiClient<{ data: { id: number; name: string }[] }>(`${BASE(locale)}/product-options?${params}`, {
      requiresAuth: true,
      signal,
    });
  },

  /** Upload featured image for blog. POST multipart with field "photo". */
  async uploadPhoto(locale: string, blogId: number, file: File): Promise<BlogPhotoUploadResponse> {
    const form = new FormData();
    form.append("photo", file);
    return apiClient<BlogPhotoUploadResponse>(`${BASE(locale)}/${blogId}/photo`, {
      method: "POST",
      body: form,
      requiresAuth: true,
    });
  },

  /** Upload inline image for blog body. POST multipart with field "image". Returns URL to use in <img src>. */
  async uploadInlineImage(locale: string, file: File): Promise<BlogInlineImageUploadResponse> {
    const form = new FormData();
    form.append("image", file);
    return apiClient<BlogInlineImageUploadResponse>(`${BASE(locale)}/inline-image`, {
      method: "POST",
      body: form,
      requiresAuth: true,
    });
  },

  /** Remove featured image from blog. */
  async deletePhoto(locale: string, blogId: number): Promise<{ success: boolean; data: null }> {
    return apiClient<{ success: boolean; data: null }>(`${BASE(locale)}/${blogId}/photo`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  /** List categories (admin). */
  async listCategories(locale: string, params?: BlogCategoriesListParams): Promise<BlogCategoriesListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    const endpoint = `${BASE(locale)}/categories${buildQueryString(query)}`;
    return apiClient<BlogCategoriesListResponse>(endpoint, { method: "GET", requiresAuth: true });
  },

  /** List tags (admin). */
  async listTags(locale: string, params?: BlogTagsListParams): Promise<BlogTagsListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    const endpoint = `${BASE(locale)}/tags${buildQueryString(query)}`;
    return apiClient<BlogTagsListResponse>(endpoint, { method: "GET", requiresAuth: true });
  },

  /** Get one category (admin). */
  async getCategory(locale: string, id: number): Promise<BlogCategorySingleResponse> {
    return apiClient<BlogCategorySingleResponse>(`${BASE(locale)}/categories/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Create category (admin). */
  async createCategory(locale: string, data: BlogCategoryCreateUpdate): Promise<BlogCategorySingleResponse> {
    return apiClient<BlogCategorySingleResponse>(`${BASE(locale)}/categories`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Update category (admin). */
  async updateCategory(locale: string, id: number, data: Partial<BlogCategoryCreateUpdate>): Promise<BlogCategorySingleResponse> {
    return apiClient<BlogCategorySingleResponse>(`${BASE(locale)}/categories/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Delete category (admin). Fails if any blog uses it. */
  async deleteCategory(locale: string, id: number): Promise<{ success: boolean; data: null }> {
    return apiClient<{ success: boolean; data: null }>(`${BASE(locale)}/categories/${id}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },

  /** Get one tag (admin). */
  async getTag(locale: string, id: number): Promise<BlogTagSingleResponse> {
    return apiClient<BlogTagSingleResponse>(`${BASE(locale)}/tags/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Create tag (admin). */
  async createTag(locale: string, data: BlogTagCreateUpdate): Promise<BlogTagSingleResponse> {
    return apiClient<BlogTagSingleResponse>(`${BASE(locale)}/tags`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Update tag (admin). */
  async updateTag(locale: string, id: number, data: Partial<BlogTagCreateUpdate>): Promise<BlogTagSingleResponse> {
    return apiClient<BlogTagSingleResponse>(`${BASE(locale)}/tags/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Delete tag (admin). Detaches from all blogs. */
  async deleteTag(locale: string, id: number): Promise<{ success: boolean; data: null }> {
    return apiClient<{ success: boolean; data: null }>(`${BASE(locale)}/tags/${id}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },
};
