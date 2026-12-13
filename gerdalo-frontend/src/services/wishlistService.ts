import apiClient from "@/lib/api-client";
import type { ProductPage } from "./productService";

const endpoint = (locale: string) => `/${locale}/v1/account/wishlist`;
const privateRequest = { requiresAuth: true, disable401Redirect: true, cache: "no-store" } as const;

export const wishlistService = {
  ids(locale: string, signal: AbortSignal) {
    return apiClient<{ data: number[] }>(`${endpoint(locale)}/ids`, { ...privateRequest, signal });
  },
  list(locale: string, page: number, signal: AbortSignal) {
    const query = new URLSearchParams({ locale, page: String(page) });
    return apiClient<ProductPage>(`${endpoint(locale)}?${query}`, { ...privateRequest, signal });
  },
  save(locale: string, productId: number, favorite: boolean) {
    return apiClient<void>(`${endpoint(locale)}/${productId}?locale=${encodeURIComponent(locale)}`, {
      ...privateRequest, method: favorite ? "PUT" : "DELETE",
    });
  },
};
