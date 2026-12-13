import apiClient from "@/lib/api-client";
import type {
  CreateRoleRequest,
  RoleResponse,
  RolesListResponse,
  UpdateRoleRequest,
} from "@/types/rbac";

export class RolesService {
  static async list(
    locale: string,
    params?: { per_page?: number; page?: number; search?: string }
  ): Promise<RolesListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.per_page != null) searchParams.set("per_page", String(params.per_page));
    if (params?.page != null) searchParams.set("page", String(params.page));
    if (params?.search) searchParams.set("search", params.search);
    const qs = searchParams.toString();
    return apiClient<RolesListResponse>(`/${locale}/v1/website/roles${qs ? `?${qs}` : ""}`, {
      method: "GET",
      requiresAuth: true,
    });
  }

  static async get(locale: string, id: number): Promise<RoleResponse> {
    return apiClient<RoleResponse>(`/${locale}/v1/website/roles/${id}`, {
      method: "GET",
      requiresAuth: true,
    });
  }

  static async create(locale: string, data: CreateRoleRequest): Promise<RoleResponse> {
    return apiClient<RoleResponse>(`/${locale}/v1/website/roles`, {
      method: "POST",
      body: JSON.stringify(data),
      requiresAuth: true,
    });
  }

  static async update(locale: string, id: number, data: UpdateRoleRequest): Promise<RoleResponse> {
    return apiClient<RoleResponse>(`/${locale}/v1/website/roles/${id}`, {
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
      `/${locale}/v1/website/roles/${id}`,
      {
        method: "DELETE",
        requiresAuth: true,
      }
    );
  }
}
