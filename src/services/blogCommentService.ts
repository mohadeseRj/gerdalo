/**
 * Blog Comments API – public list + guest submit; likes require auth.
 */
import apiClient from "@/lib/api-client";
import type {
  BlogCommentSubmitPayload,
  BlogCommentSubmitResponse,
  BlogCommentsListResponse,
  BlogCommentSingleResponse,
  BlogCommentPublic,
  BlogCommentAdmin,
  BlogCommentUpdateRequest,
} from "@/types/blog";
import type { BlogCommentsListParams } from "@/types/blog";

const PUBLIC_BASE = (locale: string) => `/${locale}/v1/blog`;
const ADMIN_BASE = (locale: string) => `/${locale}/v1/website/blog`;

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

export const blogCommentService = {
  async submit(
    locale: string,
    payload: BlogCommentSubmitPayload
  ): Promise<BlogCommentSubmitResponse> {
    return apiClient<BlogCommentSubmitResponse>(`${PUBLIC_BASE(locale)}/comments`, {
      method: "POST",
      body: JSON.stringify(payload),
      disable401Redirect: true,
    });
  },

  async like(locale: string, commentId: number): Promise<{ success: boolean; data: BlogCommentPublic }> {
    return apiClient(`${PUBLIC_BASE(locale)}/comments/${commentId}/like`, {
      method: "POST",
      requiresAuth: true,
      disable401Redirect: true,
    });
  },

  async unlike(locale: string, commentId: number): Promise<{ success: boolean; data: BlogCommentPublic }> {
    return apiClient(`${PUBLIC_BASE(locale)}/comments/${commentId}/like`, {
      method: "DELETE",
      requiresAuth: true,
      disable401Redirect: true,
    });
  },

  async listForBlog(
    locale: string,
    blogId: number,
    params?: { per_page?: number; page?: number }
  ): Promise<BlogCommentsListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    const endpoint = `${PUBLIC_BASE(locale)}/${blogId}/comments${buildQueryString(query)}`;
    return apiClient<BlogCommentsListResponse>(endpoint, { method: "GET", disable401Redirect: true });
  },

  async listAdmin(
    locale: string,
    params?: BlogCommentsListParams
  ): Promise<BlogCommentsListResponse> {
    const query: Record<string, string | number | undefined> = {};
    if (params?.blog_id != null) query.blog_id = params.blog_id;
    if (params?.status) query.status = params.status;
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    const endpoint = `${ADMIN_BASE(locale)}/comments${buildQueryString(query)}`;
    return apiClient<BlogCommentsListResponse>(endpoint, {
      method: "GET",
      requiresAuth: true,
    });
  },

  async getAdmin(
    locale: string,
    id: number
  ): Promise<BlogCommentSingleResponse> {
    return apiClient<BlogCommentSingleResponse>(
      `${ADMIN_BASE(locale)}/comments/${id}`,
      { method: "GET", requiresAuth: true }
    );
  },

  async approve(locale: string, id: number): Promise<BlogCommentSingleResponse> {
    return apiClient<BlogCommentSingleResponse>(
      `${ADMIN_BASE(locale)}/comments/${id}/approve`,
      { method: "POST", requiresAuth: true }
    );
  },

  async reject(locale: string, id: number): Promise<BlogCommentSingleResponse> {
    return apiClient<BlogCommentSingleResponse>(
      `${ADMIN_BASE(locale)}/comments/${id}/reject`,
      { method: "POST", requiresAuth: true }
    );
  },

  async update(
    locale: string,
    id: number,
    payload: BlogCommentUpdateRequest
  ): Promise<BlogCommentSingleResponse> {
    return apiClient<BlogCommentSingleResponse>(
      `${ADMIN_BASE(locale)}/comments/${id}`,
      { method: "PUT", body: JSON.stringify(payload), requiresAuth: true }
    );
  },

  async delete(locale: string, id: number): Promise<{ success: boolean; code?: string; message?: string; data: null }> {
    return apiClient<{ success: boolean; code?: string; message?: string; data: null }>(
      `${ADMIN_BASE(locale)}/comments/${id}`,
      { method: "DELETE", requiresAuth: true }
    );
  },

  async latest(locale: string, limit = 5): Promise<import("@/types/blog").BlogLatestComment[]> {
    try {
      const res = await apiClient<{
        success: boolean;
        data: import("@/types/blog").BlogLatestComment[];
      }>(`${PUBLIC_BASE(locale)}/comments/latest?limit=${limit}`, { method: "GET" });
      return res?.data ?? [];
    } catch {
      return [];
    }
  },
};
