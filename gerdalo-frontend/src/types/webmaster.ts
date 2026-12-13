import type { AvatarObject } from '@/types/user';

export interface Webmaster {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  type: 'webmaster';
  is_active: boolean;
  role_ids: string[];
  notes?: string;
  email_verified_at?: string;
  created_at: string;
  updated_at: string;
  /** Avatar object (null when no avatar). Use avatar?.url for display. */
  avatar?: AvatarObject | null;
}

export interface CreateWebmasterRequest {
  first_name: string;
  last_name: string;
  email: string;
  phone?: string;
  password: string;
  password_confirmation: string;
  role_ids?: string[];
  notes?: string;
  is_active?: boolean;
}

export interface UpdateWebmasterRequest {
  first_name?: string;
  last_name?: string;
  email?: string;
  phone?: string;
  password?: string;
  password_confirmation?: string;
  role_ids?: string[];
  notes?: string;
  is_active?: boolean;
}

export interface WebmastersListResponse {
  success: boolean;
  code: string;
  message: string;
  data: {
    current_page: number;
    data: Webmaster[];
    total: number;
    per_page: number;
  };
}

export interface WebmasterResponse {
  success: boolean;
  code: string;
  message: string;
  data: Webmaster;
}