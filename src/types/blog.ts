/**
 * Types for the public Blog API: api/{lang}/v1/blog
 * Only published blogs are returned.
 */

export interface BlogPhoto {
  id: number;
  url: string;
  width: number;
  height: number;
  size_kb: number;
}

export interface BlogCategoryRef {
  id: number;
  name: string;
  slug: string;
}

export interface BlogTagRef {
  id: number;
  name: string;
  slug: string;
}

export interface RelatedBlogRef {
  id: number;
  title: string;
  slug: string;
  photo?: BlogPhoto | null;
}

import type { Product } from "@/services/productService";

export type BlogTocItem = { id: string; text: string; level: number };

export interface Blog {
  product_ids?: number[];
  products?: Product[];
  toc?: BlogTocItem[];
  faqs?: BlogFaqPublic[];
  id: number;
  locale: "fa" | "en";
  title: string;
  slug: string;
  summary: string;
  body: string;
  published_at: string | null;
  created_at?: string;
  last_modified: string;
  photo: BlogPhoto | null;
  category: BlogCategoryRef;
  author?: BlogAuthorRef | null;
  tags: BlogTagRef[];
  related_blogs: RelatedBlogRef[];
  /** Count of approved comments (from public blog API). */
  approved_comments_count?: number;
  /** Admin list: anchor links to same site in body HTML. */
  internal_links_count?: number;
  /** Admin list: anchor links to other sites in body HTML. */
  external_links_count?: number;
}

export interface BlogCategory {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  blogs_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface BlogAuthorRef {
  id: number;
  name: string;
  slug: string;
  short_bio?: string | null;
  job_title?: string | null;
  photo?: BlogPhoto | null;
}

export interface BlogAuthor extends BlogAuthorRef {
  bio?: string | null;
  socials?: Record<string, string> | null;
  meta_title?: string | null;
  meta_description?: string | null;
  blogs_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface BlogTag {
  id: number;
  name: string;
  slug: string;
  created_at?: string;
  updated_at?: string;
}

/** Paginated data wrapper from API */
export interface BlogPaginatedData<T> {
  current_page: number;
  data: T[];
  per_page: number;
  total: number;
  last_page: number;
  from: number;
  to: number;
  all_count?: number;
  published_count?: number;
  draft_count?: number;
}

export interface BlogListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogPaginatedData<Blog>;
}

export interface BlogSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: Blog;
}

export interface BlogCategoriesListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogPaginatedData<BlogCategory>;
}

export interface BlogTagsListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogPaginatedData<BlogTag>;
}

/** Single category response (admin get/create/update) */
export interface BlogCategorySingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogCategory;
}

/** Single tag response (admin get/create/update) */
export interface BlogTagSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogTag;
}

export interface BlogListParams {
  per_page?: number;
  page?: number;
  search?: string;
  category_id?: number;
  status?: "published" | "draft" | "scheduled";
  tag_ids?: number[]; // API expects comma-separated, service will join
}

export interface BlogCategoriesListParams {
  per_page?: number;
  page?: number;
  search?: string;
}

export interface BlogTagsListParams {
  per_page?: number;
  page?: number;
  search?: string;
}

/** Partial payload for PUT api/{lang}/v1/website/blog/{id} */
export interface BlogUpdateRequest {
  product_ids?: number[];
  title?: string;
  slug?: string;
  summary?: string;
  blog_category_id?: number;
  author_id?: number | null;
  blog_tag_ids?: number[];
  published_at?: string | null;
  locale?: "fa" | "en";
  body?: string;
  photo_id?: number | null;
  related_blog_ids?: number[];
}

/** Payload for POST/PUT category */
export interface BlogCategoryCreateUpdate {
  name: string;
  slug: string;
  description?: string | null;
}

/** Payload for POST/PUT tag */
export interface BlogTagCreateUpdate {
  name: string;
  slug: string;
}

// ─── Blog FAQs (generic by type + entity_id) ─────────────────────────────────

export interface BlogFaqAdmin {
  id: number;
  type: string;
  entity_id: number | null;
  title: string;
  body: string | null;
  is_active: boolean;
  sort_order: number | null;
  created_at?: string;
  updated_at?: string;
}

export interface BlogFaqPublic {
  id: number;
  title: string;
  body: string | null;
  sort_order: number | null;
}

export interface BlogFaqListParams {
  type?: string;
  entity_id?: number;
  is_active?: boolean;
  search?: string;
  per_page?: number;
  page?: number;
}

export interface BlogFaqListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogPaginatedData<BlogFaqAdmin>;
}

export interface BlogFaqSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogFaqAdmin;
}

// ─── Blog comments (BLOG_COMMENTS_API) ───────────────────────────────────────

/** Public comment item – from GET /api/{lang}/v1/blog/{blogId}/comments */
export interface BlogCommentPublic {
  id: number;
  parent_id?: number | null;
  name: string;
  last_name: string;
  body: string;
  created_at: string;
  avatar_url?: string | null;
  likes_count: number;
  liked_by_current_user: boolean;
  replies?: BlogCommentPublic[];
}

/** Payload for POST /api/{lang}/v1/blog/comments (guest; no auth). */
export interface BlogCommentSubmitPayload {
  blog_id: number;
  parent_id?: number | null;
  name: string;
  email?: string;
  body: string;
  /** Honeypot – must stay empty. */
  website_url?: string;
}

/** Admin comment item – from GET /api/{lang}/v1/website/blog/comments. */
export interface BlogCommentAdmin {
  id: number;
  blog_id: number;
  blog?: { id: number; title: string; slug: string };
  email: string;
  name: string;
  last_name: string;
  body: string;
  status: "pending" | "approved" | "rejected";
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
}

/** Response for POST .../blog/comments (submit). */
export interface BlogCommentSubmitResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: { id: number; status: string };
}

/** Paginated comments (public or admin list). */
export interface BlogCommentsListResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogPaginatedData<BlogCommentPublic | BlogCommentAdmin>;
}

/** Single comment response (admin get/approve/reject). */
export interface BlogCommentSingleResponse {
  success: boolean;
  code?: string;
  message?: string;
  data: BlogCommentAdmin;
}

export interface BlogCommentsListParams {
  blog_id?: number;
  status?: "pending" | "approved" | "rejected";
  per_page?: number;
  page?: number;
}

/** Payload for PUT api/{lang}/v1/website/blog/comments/{id} */
export interface BlogCommentUpdateRequest {
  name?: string;
  last_name?: string;
  email?: string;
  body?: string;
  status?: "pending" | "approved" | "rejected";
  created_at?: string;
}
