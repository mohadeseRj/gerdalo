import { productApiPath } from '@/lib/product-locale';
import apiClient from '@/lib/api-client';
export interface Product {
  id: number; slug: string; name: string; main_image_url: string | null; category_name: string | null;
  original_price: number | null; final_price: number | null; has_discount: boolean; discount_percent: number;
}
export interface ProductPage { data: Product[]; current_page: number; last_page: number; total: number }
export interface Category { id: number; name: string }
export const productService = {
  list(params: URLSearchParams, signal: AbortSignal, locale: string) {
    return apiClient<ProductPage>(productApiPath('products', locale, params), { signal, disable401Redirect: true });
  },
  async categories(signal: AbortSignal, locale: string): Promise<Category[]> {
    const result: Category[] = [];
    let page = 1;
    let last = 1;
    do {
      const response = await apiClient<{ data: Category[]; last_page: number }>(productApiPath('categories', locale, new URLSearchParams({ page: String(page) })), { signal, disable401Redirect: true });
      result.push(...response.data); last = response.last_page; page++;
    } while (page <= last);
    return result;
  }
};

export interface ProductVariant {
  id: number; sku: string; color: string | null; size: string | null; model: string | null;
  original_price: number; unit_price: number; stock: number; is_active: boolean; is_purchasable: boolean;
}
export interface ProductDetail extends Product {
  default_slug: string; locale: string; translation_fallback: boolean; title: string | null; description: string | null; category_id: number | null; is_purchasable: boolean;
  images: { url: string; alt: string | null; position: number }[];
  variants: ProductVariant[]; related: Product[];
}
