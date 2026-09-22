/**
 * Types for the Pages API:
 * Public: GET api/{lang}/v1/pages/slug/{slug}
 * Admin:  GET/PUT api/{lang}/v1/website/pages, .../pages/{id}
 */

export interface PageFeaturedImage {
  id: number;
  url: string;
  width: number;
  height: number;
  size_kb: number;
}

export interface Page {
  id: number;
  title: string;
  slug: string;
  description: string | null;
  body: string | null;
  meta?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
  featured_image: PageFeaturedImage | null;
}

export interface PageSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: Page;
}

export interface PagePaginatedData<T> {
  current_page: number;
  data: T[];
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
}

export interface PageListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: PagePaginatedData<Page>;
}

/** Partial payload for PUT api/{lang}/v1/website/pages/{id} */
export interface PageUpdateRequest {
  title?: string;
  description?: string;
  body?: string;
  photo_id?: number | null;
  meta?: Record<string, unknown> | null;
}

/** Response for POST api/{lang}/v1/website/pages/{id}/photo */
export interface PagePhotoUploadResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: { photo: PageFeaturedImage };
}

/** Response for DELETE api/{lang}/v1/website/pages/{id}/photo */
export interface PagePhotoDeleteResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: { photo: null };
}
