import apiClient from "@/lib/api-client";
import type { PermissionsCatalogResponse } from "@/types/rbac";

export class PermissionsService {
  static async list(
    locale: string,
    params?: { search?: string }
  ): Promise<PermissionsCatalogResponse> {
    const searchParams = new URLSearchParams();
    if (params?.search) searchParams.set("search", params.search);
    const qs = searchParams.toString();
    return apiClient<PermissionsCatalogResponse>(
      `/${locale}/v1/website/permissions${qs ? `?${qs}` : ""}`,
      {
        method: "GET",
        requiresAuth: true,
      }
    );
  }
}
