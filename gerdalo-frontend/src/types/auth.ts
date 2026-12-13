import type { Tombstone } from "@/types/tombstone";

/** Same shape as user avatar from API (Media::toAvatarArray()). */
export interface AuthUserAvatar {
  id: number;
  url: string | null;
  width: number | null;
  height: number | null;
  size_kb: number;
}

export interface User {
  id: number;
  email: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  about?: string | null;
  type: 'customer' | 'designer' | 'admin';
  can_sell?: boolean;
  role_ids: number[];
  roles?: { id: number; name: string; display_name: string }[];
  permissions?: string[];
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  email_verified: boolean;
  /** Avatar object (null when no avatar). Use user.avatar?.url for display. */
  avatar?: AuthUserAvatar | null;
  /** Profile fields (from /users/profile or /auth/me) */
  region_id?: number | null;
  country_id?: number | null;
  position?: string | null;
  region?: { id: number; name: string; code?: string } | null;
  country?: { id: number; name: string } | null;
  counterparty?: { id: number; name: string } | null;
  sectors?: { id: number; name: string }[];
  sub_sectors?: { id: number; name: string; sector_id?: number }[];
  /** When true, user can access the Directory page (view-only search for users and counterparties). */
  can_access_directory?: boolean;
  /** Last successful login (ISO datetime). From /auth/me. */
  last_login_at?: string | null;
  /** Last failed login attempt (ISO datetime). From /auth/me. */
  last_failed_login_at?: string | null;
  /** Credentials (tombstones) returned by /auth/me when available. */
  tombstones?: Tombstone[];
}

/** Partial update; only send fields that change. */
export interface ProfileUpdateRequest {
  first_name?: string;
  last_name?: string;
  about?: string | null;
  role_ids?: number[] | null;
  sector_ids?: number[] | null;
  sub_sector_ids?: number[] | null;
  region_id?: number | null;
  country_id?: number | null;
  position?: string | null;
  phone?: string | null;
}

export interface LoginRequest {
  /** Admin sign-in (email). Marketplace uses phone. */
  email?: string;
  /** Marketplace sign-in (phone). */
  phone?: string;
  password: string;
}

export type MarketplaceUserType = "customer" | "designer";

export interface RegisterRequest {
  first_name: string;
  last_name: string;
  phone: string;
  password: string;
  password_confirmation: string;
  type: MarketplaceUserType;
}

export interface LoginResponse {
  success: boolean;
  data: {
    access_token: string;
    token_type: string;
    expires_in_minutes: number;
    user: User;
  };
}

export interface RegisterResponse {
  success: boolean;
  message: string;
  data: {
    id: number;
    email: string;
    full_name: string;
    email_verified: boolean;
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  message?: string;
  data?: T;
  /** Validation errors from API (e.g. 422). */
  errors?: Record<string, string[]>;
}

export interface ForgotPasswordRequest {
  email: string;
}

export interface ResetPasswordRequest {
  email: string;
  token: string;
  password: string;
  password_confirmation: string;
}

/** Visibility settings for public profile. GET/PUT api/{lang}/v1/users/settings */
export interface UserSettings {
  email_visible: boolean;
  phone_visible: boolean;
  counterparty_visible: boolean;
  /** Whether region and country are visible on the public profile. */
  region_country_visible: boolean;
}

/** Optional booleans for partial update. */
export type UserSettingsUpdate = Partial<UserSettings>;

/** Authenticated change password (with email code). POST api/{lang}/v1/auth/password/change */
export interface ChangePasswordRequest {
  current_password: string;
  password: string;
  password_confirmation: string;
  code: string; // 5-digit code from email
}
