/**
 * Contact API:
 * Public: POST api/{lang}/v1/contact (no auth)
 * Admin:  GET/PUT/DELETE api/{lang}/v1/website/contacts (Bearer, website_editor)
 */
import apiClient from "@/lib/api-client";
import type {
  ContactSubmitRequest,
  ContactSubmitResponse,
  ContactUpdateRequest,
  ContactListResponse,
  ContactSingleResponse,
} from "@/types/contact";

const PUBLIC_BASE = (locale: string) => `/${locale}/v1/contact`;
const ADMIN_BASE = (locale: string) => `/${locale}/v1/website/contacts`;

function buildQuery(params: { per_page?: number; page?: number; search?: string; status?: string }): string {
  const search = new URLSearchParams();
  if (params.per_page != null) search.set("per_page", String(params.per_page));
  if (params.page != null) search.set("page", String(params.page));
  if (params.search?.trim()) search.set("search", params.search.trim());
  if (params.status) search.set("status", params.status);
  const qs = search.toString();
  return qs ? `?${qs}` : "";
}

export const contactService = {
  /** Public submit (no auth). Returns 201 on success; throws ApiError on 422/429. */
  async submit(locale: string, data: ContactSubmitRequest): Promise<ContactSubmitResponse> {
    return apiClient<ContactSubmitResponse>(PUBLIC_BASE(locale), {
      method: "POST",
      body: JSON.stringify(data),
    });
  },

  /** List contacts (admin). status = unread | read | replied */
  async list(
    locale: string,
    params?: { per_page?: number; page?: number; search?: string; status?: "unread" | "read" | "replied" }
  ): Promise<ContactListResponse> {
    const endpoint = `${ADMIN_BASE(locale)}${buildQuery({
      per_page: params?.per_page ?? 15,
      page: params?.page,
      search: params?.search,
      status: params?.status,
    })}`;
    return apiClient<ContactListResponse>(endpoint, { method: "GET", requiresAuth: true });
  },

  /** Get one contact (admin). */
  async get(locale: string, id: number): Promise<ContactSingleResponse> {
    return apiClient<ContactSingleResponse>(`${ADMIN_BASE(locale)}/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  },

  /** Update contact (admin): read_at, replied_at, admin_notes. */
  async update(locale: string, id: number, data: ContactUpdateRequest): Promise<ContactSingleResponse> {
    return apiClient<ContactSingleResponse>(`${ADMIN_BASE(locale)}/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  },

  /** Delete contact (admin). */
  async delete(locale: string, id: number): Promise<{ success: boolean; code?: string; message?: string; data: null }> {
    return apiClient<{ success: boolean; code?: string; message?: string; data: null }>(
      `${ADMIN_BASE(locale)}/${id}`,
      { method: "DELETE", requiresAuth: true }
    );
  },
};
