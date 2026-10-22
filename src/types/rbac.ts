export interface RbacPermission {
  id: number;
  name: string;
  display_name: string;
  group: string;
  description: string | null;
  guard_name?: string;
  roles_count?: number;
  roles?: RbacRoleSummary[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface RbacRoleSummary {
  id: number;
  name: string;
  display_name: string;
  description?: string | null;
}

export interface RbacRole {
  id: number;
  name: string;
  display_name: string;
  description: string | null;
  guard_name?: string;
  permissions_count?: number;
  permission_ids: number[];
  permissions: RbacPermission[];
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PermissionGroup {
  group: string;
  permissions: RbacPermission[];
}

export interface PermissionsCatalogResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: {
    groups: PermissionGroup[];
    total: number;
  };
}

export interface PermissionResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: RbacPermission;
}

export interface RolesListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: {
    current_page: number;
    data: RbacRole[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface RoleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: RbacRole;
}

export interface CreateRoleRequest {
  name?: string;
  display_name: string;
  description?: string | null;
  permission_ids?: number[];
}

export interface UpdateRoleRequest {
  name?: string;
  display_name: string;
  description?: string | null;
  permission_ids?: number[];
}
