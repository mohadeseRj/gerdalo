/**
 * Blog FAQs API – generic by type + entity_id.
 * Public: GET /api/{lang}/v1/blog/{blogId}/faqs (no auth, type=blog).
 * Admin: CRUD /api/{lang}/v1/website/blog/faqs (Bearer, website_editor).
 */
import apiClient from "@/lib/api-client";
import type {
  BlogFaqAdmin,
  BlogFaqPublic,
  BlogFaqListParams,
  BlogFaqListResponse,
  BlogFaqSingleResponse,
} from "@/types/blog";

const PUBLIC_BASE = (locale: string) => `/${locale}/v1/blog`;
const ADMIN_BASE = (locale: string) => `/${locale}/v1/website/blog`;

function buildQueryString(params: Record<string, string | number | boolean | undefined>): string {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") {
      searchParams.set(key, String(value));
    }
  }
  const qs = searchParams.toString();
  return qs ? `?${qs}` : "";
}

export const blogFaqService = {
  /** Admin: list FAQs with optional filters (type, entity_id, active, search). */
  async listAdmin(locale: string, params?: BlogFaqListParams): Promise<BlogFaqListResponse> {
    const query: Record<string, string | number | boolean | undefined> = {};
    if (params?.type) query.type = params.type;
    if (params?.entity_id != null) query.entity_id = params.entity_id;
    if (params?.is_active != null) query.is_active = params.is_active ? 1 : 0;
    if (params?.search) query.search = params.search;
    if (params?.per_page != null) query.per_page = params.per_page;
    if (params?.page != null) query.page = params.page;
    const endpoint = `${ADMIN_BASE(locale)}/faqs${buildQueryString(query)}`;
    return apiClient<BlogFaqListResponse>(endpoint, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Admin: create FAQ. Defaults is_active=true server-side when omitted. */
  async createAdmin(
    locale: string,
    payload: Partial<Pick<BlogFaqAdmin, "type" | "entity_id" | "title" | "body" | "is_active" | "sort_order">>
  ): Promise<BlogFaqSingleResponse> {
    return apiClient<BlogFaqSingleResponse>(`${ADMIN_BASE(locale)}/faqs`, {
      method: "POST",
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  /** Admin: update FAQ (partial). */
  async updateAdmin(
    locale: string,
    id: number,
    payload: Partial<Pick<BlogFaqAdmin, "title" | "body" | "is_active" | "sort_order">>
  ): Promise<BlogFaqSingleResponse> {
    return apiClient<BlogFaqSingleResponse>(`${ADMIN_BASE(locale)}/faqs/${id}`, {
      method: "PUT",
      body: JSON.stringify(payload),
      requiresAuth: true,
    });
  },

  /** Admin: delete FAQ. */
  async deleteAdmin(
    locale: string,
    id: number
  ): Promise<{ success: boolean; code?: string; message?: string; data: null }> {
    return apiClient<{ success: boolean; code?: string; message?: string; data: null }>(
      `${ADMIN_BASE(locale)}/faqs/${id}`,
      {
        method: "DELETE",
        requiresAuth: true,
      }
    );
  },

  /** Public: list active FAQs for a blog. */
  async listPublicForBlog(locale: string, blogId: number): Promise<BlogFaqPublic[]> {
    const endpoint = `${PUBLIC_BASE(locale)}/${blogId}/faqs`;
    const res = await apiClient<{
      success: boolean;
      code?: string;
      message?: string;
      data: BlogFaqPublic[];
    }>(endpoint, { method: "GET" });
    return res.data ?? [];
  },
};

