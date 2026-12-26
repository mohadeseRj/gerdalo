import type { AvatarObject } from "@/types/user";

export interface WebsiteAdmin {
  id: number;
  identifier?: string;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string | null;
  user_type?: string;
  type?: string;
  position?: string | null;
  is_active: boolean;
  role_ids?: number[];
  roles?: { id: number; name: string; display_name: string; description?: string | null }[];
  email_verified_at?: string | null;
  created_at?: string;
  updated_at?: string;
  avatar?: AvatarObject | null;
}

export interface CreateWebsiteAdminRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  position?: string;
  is_active?: boolean;
  role_ids?: number[];
}

export interface UpdateWebsiteAdminRequest {
  password?: string;
  password_confirmation?: string;
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string | null;
  position?: string | null;
  is_active?: boolean;
  role_ids?: number[];
}

export interface WebsiteAdminsListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: WebsiteAdmin[];
    per_page: number;
    total: number;
    last_page: number;
    from: number;
    to: number;
  };
}

export interface WebsiteAdminResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: WebsiteAdmin;
}
