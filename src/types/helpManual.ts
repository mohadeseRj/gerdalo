/**
 * Help & Manuals – types for public and webmaster API.
 * Public: GET /api/{lang}/v1/help-manuals, GET /api/{lang}/v1/help-manuals/{id}, POST .../rate
 *   - Only returns manuals with user_type='user'. {id} is the help manual ID, not category ID.
 * Webmaster: /api/{lang}/v1/webmaster/help-manual-categories, .../help-manuals
 *   - Returns all manuals (user + webmaster). Use for webmaster UI when viewing any manual by ID.
 */

export interface HelpManualCategory {
  id: number;
  title: string;
  slug: string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;
}

export interface HelpManualMedia {
  id: number;
  url: string;
  mime_type: string;
  /** Logical type from backend, e.g. "image" | "document" | "video". */
  type: string;
  alt_text?: string | null;
  description?: string | null;
}

export interface HelpManualAsset {
  /** Media ID attached to the help manual (matches Media.id). */
  id: number;
  /** Direct URL to the media file. */
  url: string;
  /** Logical media type, e.g. "image" | "document" | "video". */
  type: string;
  /** Original filename uploaded by the user. */
  original_filename: string;
  /** MIME type returned by Media API, e.g. "image/webp", "application/pdf". */
  mime_type: string;
  /** File size in bytes. */
  size: number;
  /** Sort order within the help manual's assets array. */
  sort_order: number;
  /** Optional alt text for the asset. */
  alt_text?: string | null;
  /** Optional description for the asset. */
  description?: string | null;
}

export interface HelpManual {
  id: number;
  title: string;
  body: string;
  category_id: number;
  category: HelpManualCategory;
  user_type: "user" | "webmaster";
  sort_order: number;
  helpful_count: number;
  not_helpful_count: number;
  created_at: string;
  updated_at: string;
  /** Optional list of attached media assets returned by API. */
  assets?: HelpManualAsset[];
  /** Present when request is authenticated. */
  user_rated?: boolean;
  /** Present when request is authenticated. */
  user_is_helpful?: boolean;
}

export interface HelpManualsListParams {
  per_page?: number;
  page?: number;
  search?: string;
  category_id?: number;
  category_slug?: string;
  /** Webmaster list only. */
  user_type?: "user" | "webmaster";
}

export interface PaginatedHelpManuals {
  current_page: number;
  data: HelpManual[];
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
}

export interface HelpManualsListResponse {
  success: boolean;
  code: string;
  message: string;
  data: PaginatedHelpManuals;
}

export interface HelpManualSingleResponse {
  success: boolean;
  code: string;
  message: string;
  data: HelpManual;
}

export interface HelpManualCategoriesResponse {
  success: boolean;
  code: string;
  message: string;
  data: HelpManualCategory[];
}

export interface HelpManualRateResponse {
  success: boolean;
  code: string;
  message: string;
  data: { is_helpful: boolean; rated: boolean };
}

export interface CreateHelpManualRequest {
  title: string;
  body: string;
  category_id: number;
  user_type: "user" | "webmaster";
  sort_order?: number;
}

export interface UpdateHelpManualRequest {
  title?: string;
  body?: string;
  category_id?: number;
  user_type?: "user" | "webmaster";
  sort_order?: number;
}

export interface CreateHelpManualCategoryRequest {
  title: string;
  slug?: string;
}

export interface UpdateHelpManualCategoryRequest {
  title?: string;
  slug?: string;
}
