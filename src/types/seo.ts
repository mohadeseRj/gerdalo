/**
 * SEO module types – align with backend API (Website SEO module).
 */

export type SitenamePosition = "no" | "beginning" | "end";

export type TextDirection = "ltr" | "rtl";

export interface SEOSettings {
  sitename: string;
  sitename_separator: string;
  sitename_position: SitenamePosition;
  site_description?: string;
  default_indexable?: boolean;
  robots_txt?: string;
  favicon?: {
    id: number;
    url: string;
    width: number;
    height: number;
    size_kb: number;
  } | null;
  theme_colors?: Record<string, string> | null;
  text_direction?: TextDirection;
}

/** Static page slug for SEO (matches API page keys). */
export type SEOStaticPageKey =
  | "homepage"
  | "about"
  | "contact"
  | "blog-parent";

/** Public API: GET /seo response. */
export interface SEOOpenGraph {
  og_title?: string | null;
  og_description?: string | null;
  og_image?: string | null;
  og_url?: string | null;
  og_type?: "article" | "website" | null;
}

export interface SEOPageData extends SEOOpenGraph {
  page_key: string;
  entity_id?: number;
  entity_slug?: string;
  seo_title: string;
  seo_title_raw: string;
  seo_description: string | null;
  is_indexable: boolean;
  canonical_url: string | null;
  include_sitename: boolean;
  settings: SEOSettings;
}

/** Admin: static page SEO (list item). */
export interface SEOStaticPage {
  id: number;
  slug: string;
  seo_title: string;
  seo_description: string | null;
  is_indexable: boolean;
  canonical_url: string | null;
  include_sitename: boolean;
  created_at: string;
  updated_at: string;
}

/** Admin: update static page payload. */
export interface SEOStaticPageUpdate {
  seo_title?: string;
  seo_description?: string | null;
  is_indexable?: boolean;
  canonical_url?: string | null;
  include_sitename?: boolean;
}

/** Admin: pattern (blog_category / blog_post). */
export interface SEOPattern {
  id: number;
  type: "blog_category" | "blog_post";
  seo_title_pattern: string;
  seo_description_pattern: string | null;
  is_indexable: boolean;
  canonical_url_pattern: string | null;
  include_sitename: boolean;
  created_at: string;
  updated_at: string;
}

/** Admin: update pattern payload. */
export interface SEOPatternUpdate {
  seo_title_pattern?: string;
  seo_description_pattern?: string | null;
  is_indexable?: boolean;
  canonical_url_pattern?: string | null;
  include_sitename?: boolean;
}

/** Admin: override (per entity). */
export interface SEOOverride extends SEOOpenGraph {
  id: number;
  entity_type: "blog_category" | "blog_post";
  entity_id: number;
  seo_title: string;
  seo_description: string | null;
  is_indexable: boolean;
  canonical_url: string | null;
  include_sitename: boolean;
  created_at: string;
  updated_at: string;
}

/** Admin: create/update override payload. */
export interface SEOOverrideUpdate extends SEOOpenGraph {
  seo_title?: string | null;
  seo_description?: string | null;
  is_indexable?: boolean;
  canonical_url?: string | null;
  include_sitename?: boolean;
}

/** Redirect rule. */
export interface SEORedirect {
  id: number;
  old_url: string;
  new_url: string;
  code: number;
}

/** Admin: create/update redirect payload. */
export interface SEORedirectUpdate {
  old_url: string;
  new_url: string;
  code?: number;
}
