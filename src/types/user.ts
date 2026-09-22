/** Shared avatar shape from API (Media::toAvatarArray() / User::getAvatarForApi()). */
export interface AvatarObject {
  id: number;
  url: string | null;
  width: number | null;
  height: number | null;
  size_kb: number;
}

export interface UserLevel {
  id: number;
  name: string;
  level?: number;
}

/** Project summary from webmaster user API (GET /webmaster/users/{id}). */
export interface UserProject {
  id: number;
  identifier: string;
  name: string;
  project_status: string;
  project_role: { id: number; name: string };
  member_types: string[];
}

export interface User {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  about?: string | null;
  counterparty?: {
    id: number;
    name: string;
  };
  requested_counterparty_id?: number | null;
  requested_counterparty_name?: string | null;
  type: "customer" | "webmaster";
  is_active: boolean;
  role_ids: (string | number)[];
  notes?: string;
  email_verified_at?: string;
  created_at: string;
  updated_at: string;
  position?: string;
  user_level_id?: number | null;
  user_type?: string;
  region_id?: number | null;
  country_id?: number | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  deal_size_ids?: number[] | null;
  /** Nested relation (snake_case from API). Null if no matching row (e.g. no user_levels for id 0). */
  user_level?: UserLevel | null;
  region?: { id: number; name: string; code?: string } | null;
  country?: { id: number; name: string } | null;
  sectors?: { id: number; name: string }[];
  sub_sectors?: { id: number; name: string }[];
  deal_sizes?: { id: number; name: string }[];
  /** Avatar object (null when no avatar). Use avatar?.url for display. */
  avatar?: AvatarObject | null;
  /** When true, user can access the Directory page (view-only). */
  can_access_directory?: boolean;
  /** Recent projects (webmaster user detail API only). */
  projects?: UserProject[];
}

export interface CreateUserRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  about?: string;
  password?: string;
  password_confirmation?: string;
  type?: "customer" | "webmaster";
  role_ids?: number[];
  notes?: string;
  is_active?: boolean;
  position?: string;
  user_level_id?: number;
  user_type?: string;
  region_id?: number;
  country_id?: number;
  sector_ids?: number[];
  sub_sector_ids?: number[];
  deal_size_ids?: number[];
  counterparty_id?: number;
}

export interface UpdateUserRequest {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  about?: string | null;
  password?: string;
  password_confirmation?: string;
  role_ids?: number[];
  notes?: string;
  is_active?: boolean;
  position?: string;
  user_level_id?: number | null;
  user_type?: string;
  region_id?: number | null;
  country_id?: number | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  deal_size_ids?: number[] | null;
  counterparty_id?: number | null;
}

export interface UsersListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: User[];
    total: number;
    per_page: number;
  };
}

export interface UserResponse {
  success: boolean;
  code: string;
  message: string;
  data: User;
}

export interface UserAvatarUploadResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    avatar: AvatarObject;
    user: { id: number; full_name: string; avatar: AvatarObject | null };
  };
}
