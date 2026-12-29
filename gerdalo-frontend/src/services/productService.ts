import { productApiPath } from '@/lib/product-locale';
import apiClient from '@/lib/api-client';
import type { TaxonomyLink } from '@/types/taxonomy';
import type { PublicFilter } from './catalogFilterService';
export interface Product {
  locale?: string; id: number; slug: string; name: string; main_image_url: string | null; category_name: string | null;
  original_price: number | null; final_price: number | null; has_discount: boolean; discount_percent: number;
  is_purchasable?: boolean;
  price_incomplete?: boolean;
  kind?: string; designer_name?: string; designer_slug?: string; design_version_id?: number; model?: string; models?: { slug: string; name: string }[]; deal?: boolean; variant_id?: number | null; color_key?: string | null; discount_amount?: number | null;
  colors?: { label: string; swatch: string }[];
}
export interface ProductPage { data: Product[]; current_page: number; last_page: number; total: number; facets?: PublicFilter[] }
export interface Category { id: number; name: string; slug: string; parent_id?: number | null; raw_count?: number; image_path?: string | null }
export interface ListingOption { value: string; label: string; count: number; parent?: string; swatch?: string }
export interface ListingPage extends ProductPage {
  options: Record<string, ListingOption[]>;
  selected: Record<string, string[]>;
}
export const productService = {
  listing(params: URLSearchParams, signal: AbortSignal, locale: string) {
    return apiClient<ListingPage>(productApiPath('catalog-listing', locale, params), { signal, publicRequest: true, disable401Redirect: true });
  },
  list(params: URLSearchParams, signal: AbortSignal, locale: string) {
    return apiClient<ProductPage>(productApiPath('products', locale, params), { signal, publicRequest: true, disable401Redirect: true });
  },
  async categories(signal: AbortSignal, locale: string): Promise<Category[]> {
    const result: Category[] = [];
    let page = 1;
    let last = 1;
    do {
      const response = await apiClient<{ data: Category[]; last_page: number }>(productApiPath('categories', locale, new URLSearchParams({ page: String(page) })), { signal, publicRequest: true, disable401Redirect: true });
      result.push(...response.data); last = response.last_page; page++;
    } while (page <= last);
    return result;
  }
};

export interface ProductVariant {
  discount_amount: number; discount_percent: number;
  price_ready?: boolean;
  id: number; sku: string; color: string | null; color_key?: string | null; size: string | null; model: string | null;
  original_price: number; unit_price: number; stock: number; is_active: boolean; is_purchasable: boolean;
}
export interface ProductDetail extends Product {
  customization?: { model: string; source: number; design: string } | null;
  locale: string; available_locales: string[]; title: string | null; description?: string; category_id: number | null; is_purchasable: boolean;
  images: { url: string; alt?: string; position: number; color_key?: string | null }[];
  color_choices?: { key: string; label: string; swatch: string }[];
  seo?: { seo_title?: string | null; seo_description?: string | null };
  variants: ProductVariant[]; related: Product[];
  collections?: TaxonomyLink[]; tags?: TaxonomyLink[];
}

/** Options and descriptive data of the ready product page. */
export interface ProductExtras {
  variant_keys: Record<string, { color: string | null; size: string | null }>;
  slugs: Record<string, string>;
  color_choices: { key: string; label: string; swatch: string }[];
  sizes: { key: string; label: string }[];
  designer: { name: string; slug: string | null } | null;
  design_name: string | null;
  design_tags: string[];
  category_path: { name: string; slug: string }[];
  intro: string[];
  specifications: { name: string; value: string }[];
  size_guide: { text: string; image: string | null } | null;
  preparation_days: number | null;
}
export interface ProductRows { same_design: Product[]; similar: Product[]; designer: Product[]; companions: Product[] }
export interface ProductPageContent { benefits: string[]; shipping: string[]; print_guide?: string; raw_benefits?: string[] }
