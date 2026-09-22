/**
 * Pages API:
 * Public: GET api/{lang}/v1/pages/slug/{slug} (no auth)
 * Admin:  GET api/{lang}/v1/website/pages, GET/PUT .../pages/{id}, POST/DELETE .../pages/{id}/photo (Bearer, website_editor)
 */
import apiClient from "@/lib/api-client";
import type {
  PageSingleResponse,
  PageListResponse,
  PagePhotoUploadResponse,
  PagePhotoDeleteResponse,
} from "@/types/page";
import type { PageUpdateRequest } from "@/types/page";

const PUBLIC_BASE = (locale: string) => `/${locale}/v1/pages`;
const ADMIN_BASE = (locale: string) => `/${locale}/v1/website/pages`;

export const pageService = {
  /**
   * Get page by slug (public, no auth). For use in server components (e.g. privacy, terms).
   */
  async getBySlug(locale: string, slug: string): Promise<PageSingleResponse> {
    const endpoint = `${PUBLIC_BASE(locale)}/slug/${encodeURIComponent(slug)}`;
    return apiClient<PageSingleResponse>(endpoint, { method: "GET" });
  },

  /** List pages (admin, paginated). Optional search for title/slug. */
  async list(
    locale: string,
    params?: { per_page?: number; page?: number; search?: string }
  ): Promise<PageListResponse> {
    const search = new URLSearchParams();
    if (params?.per_page != null) search.set("per_page", String(params.per_page));
    if (params?.page != null) search.set("page", String(params.page));
    if (params?.search?.trim()) search.set("search", params.search.trim());
    const qs = search.toString();
    const endpoint = `${ADMIN_BASE(locale)}${qs ? `?${qs}` : ""}`;
    return apiClient<PageListResponse>(endpoint, { method: "GET", requiresAuth: true });
  },

  /** Get one page by ID (admin). */
  async getById(locale: string, id: number): Promise<PageSingleResponse> {
    return apiClient<PageSingleResponse>(`${ADMIN_BASE(locale)}/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Update page (admin, partial). */
  async update(
    locale: string,
    id: number,
    data: PageUpdateRequest
  ): Promise<PageSingleResponse> {
    return apiClient<PageSingleResponse>(`${ADMIN_BASE(locale)}/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Upload featured image. POST multipart with field "photo". */
  async uploadPhoto(
    locale: string,
    pageId: number,
    file: File
  ): Promise<PagePhotoUploadResponse> {
    const form = new FormData();
    form.append("photo", file);
    return apiClient<PagePhotoUploadResponse>(
      `${ADMIN_BASE(locale)}/${pageId}/photo`,
      { method: "POST", body: form, requiresAuth: true }
    );
  },

  /** Remove featured image. */
  async deletePhoto(
    locale: string,
    pageId: number
  ): Promise<PagePhotoDeleteResponse> {
    return apiClient<PagePhotoDeleteResponse>(
      `${ADMIN_BASE(locale)}/${pageId}/photo`,
      { method: "DELETE", requiresAuth: true }
    );
  },
};
