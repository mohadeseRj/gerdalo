/**
 * Blog Authors API – public profile + admin CRUD.
 */
import apiClient from "@/lib/api-client";
import type { BlogAuthor, BlogListResponse } from "@/types/blog";

const PUBLIC_BASE = (locale: string) => `/${locale}/v1/blog`;
const ADMIN_BASE = (locale: string) => `/${locale}/v1/website/blog`;

interface ApiResponse<T> {
  success: boolean;
  code?: string;
  message?: string;
  data: T;
}

interface AuthorsListResponse {
  success: boolean;
  data: {
    current_page: number;
    data: BlogAuthor[];
    per_page: number;
    total: number;
    last_page: number;
  };
}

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

export const authorService = {
  async getBySlug(locale: string, slug: string): Promise<BlogAuthor | null> {
    try {
      const res = await apiClient<ApiResponse<BlogAuthor>>(
        `${PUBLIC_BASE(locale)}/authors/${encodeURIComponent(slug)}`,
        { method: "GET" }
      );
      return res?.data ?? null;
    } catch {
      return null;
    }
  },

  async listBlogsBySlug(
    locale: string,
    slug: string,
    params?: { per_page?: number; page?: number }
  ): Promise<BlogListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    return apiClient<BlogListResponse>(
      `${PUBLIC_BASE(locale)}/authors/${encodeURIComponent(slug)}/blogs${buildQueryString(query)}`,
      { method: "GET" }
    );
  },

  async listAdmin(
    locale: string,
    params?: { per_page?: number; page?: number; search?: string }
  ): Promise<AuthorsListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    if (params?.search) query.search = params.search;
    return apiClient<AuthorsListResponse>(`${ADMIN_BASE(locale)}/authors${buildQueryString(query)}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  async getAdmin(locale: string, id: number): Promise<ApiResponse<BlogAuthor>> {
    return apiClient(`${ADMIN_BASE(locale)}/authors/${id}`, { method: "GET", requiresAuth: true });
  },

  async create(
    locale: string,
    payload: Partial<BlogAuthor> & { name: string },
    photo?: File | null
  ): Promise<ApiResponse<BlogAuthor>> {
    if (photo) {
      const form = new FormData();
      Object.entries(payload).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        if (typeof value === "object") {
          form.append(key, JSON.stringify(value));
        } else {
          form.append(key, String(value));
        }
      });
      form.append("photo", photo);
      return apiClient(`${ADMIN_BASE(locale)}/authors`, {
        method: "POST",
        body: form,
        requiresAuth: true,
      });
    }

    return apiClient(`${ADMIN_BASE(locale)}/authors`, {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  async update(
    locale: string,
    id: number,
    payload: Partial<BlogAuthor>,
    photo?: File | null
  ): Promise<ApiResponse<BlogAuthor>> {
    if (photo) {
      const form = new FormData();
      form.append("_method", "PUT");
      Object.entries(payload).forEach(([key, value]) => {
        if (value === undefined || value === null) return;
        if (typeof value === "object") {
          form.append(key, JSON.stringify(value));
        } else {
          form.append(key, String(value));
        }
      });
      form.append("photo", photo);
      return apiClient(`${ADMIN_BASE(locale)}/authors/${id}`, {
        method: "POST",
        body: form,
        requiresAuth: true,
      });
    }

    return apiClient(`${ADMIN_BASE(locale)}/authors/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  async delete(locale: string, id: number): Promise<ApiResponse<null>> {
    return apiClient(`${ADMIN_BASE(locale)}/authors/${id}`, {
      method: "DELETE",
      requiresAuth: true,
    });
  },
};
