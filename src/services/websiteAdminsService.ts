import apiClient from "@/lib/api-client";
import type {
  WebsiteAdmin,
  CreateWebsiteAdminRequest,
  UpdateWebsiteAdminRequest,
  WebsiteAdminsListResponse,
  WebsiteAdminResponse,
} from "@/types/websiteAdmin";

export class WebsiteAdminsService {
  static async list(
    locale: string,
    params?: { per_page?: number; page?: number; search?: string }
  ): Promise<WebsiteAdminsListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.per_page != null) searchParams.set("per_page", String(params.per_page));
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.search) searchParams.set("search", params.search);
    const qs = searchParams.toString();
    const endpoint = `/${locale}/v1/website/admins${qs ? `?${qs}` : ""}`;
    return apiClient<WebsiteAdminsListResponse>(endpoint, {
      method: "GET",
      requiresAuth: true,
    });
  }

  static async get(locale: string, id: number): Promise<WebsiteAdminResponse> {
    return apiClient<WebsiteAdminResponse>(`/${locale}/v1/website/admins/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  }

  static async create(
    locale: string,
    data: CreateWebsiteAdminRequest
  ): Promise<WebsiteAdminResponse> {
    return apiClient<WebsiteAdminResponse>(`/${locale}/v1/website/admins`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  }

  static async update(
    locale: string,
    id: number,
    data: UpdateWebsiteAdminRequest
  ): Promise<WebsiteAdminResponse> {
    return apiClient<WebsiteAdminResponse>(`/${locale}/v1/website/admins/${id}`, {
      method: "PUT",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  }

  static async delete(
    locale: string,
    id: number
  ): Promise<{ success: boolean; message: string; data: null }> {
    return apiClient<{ success: boolean; message: string; data: null }>(
      `/${locale}/v1/website/admins/${id}`,
      {
        method: "DELETE",
        requiresAuth: true,
      }
    );
  }
}
