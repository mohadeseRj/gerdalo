import apiClient from "@/lib/api-client";
import type { Product } from "./productService";

export const favoriteTypes = ["ready", "raw", "design"] as const;
export type FavoriteType = (typeof favoriteTypes)[number];
export type FavoriteIds = Record<FavoriteType, number[]>;
export type FavoriteItem = { type: FavoriteType; id: number; name: string; product: Product | null };
export type FavoritePage = { data: FavoriteItem[]; current_page: number; last_page: number; total: number };
export type RestockItem = {
  variant_id: number; product_id: number | null; name: string; path: string | null;
  color: string | null; size: string | null; model: string | null;
};

const account = (locale: string) => `/${locale}/v1/account`;
const privateRequest = { requiresAuth: true, disable401Redirect: true, cache: "no-store" } as const;
const query = (locale: string, extra: Record<string, string> = {}) => new URLSearchParams({ locale, ...extra }).toString();

export const favoriteService = {
  ids(locale: string, signal: AbortSignal) {
    return apiClient<{ data: FavoriteIds }>(`${account(locale)}/favorites/ids`, { ...privateRequest, signal });
  },
  list(locale: string, type: FavoriteType | "all", page: number, signal: AbortSignal) {
    return apiClient<FavoritePage>(`${account(locale)}/favorites?${query(locale, { type, page: String(page) })}`, { ...privateRequest, signal });
  },
  save(locale: string, type: FavoriteType, id: number, favorite: boolean) {
    return apiClient<void>(`${account(locale)}/favorites/${type}/${id}?${query(locale)}`, {
      ...privateRequest, method: favorite ? "PUT" : "DELETE",
    });
  },
};

export const restockService = {
  list(locale: string, signal?: AbortSignal) {
    return apiClient<{ data: RestockItem[] }>(`${account(locale)}/restock?${query(locale)}`, { ...privateRequest, signal });
  },
  save(locale: string, variantId: number, productId: number | null, waiting: boolean) {
    return apiClient<void>(`${account(locale)}/restock/${variantId}?${query(locale)}`, {
      ...privateRequest, method: waiting ? "PUT" : "DELETE",
      ...(waiting && { body: JSON.stringify({ product_id: productId }) }),
    });
  },
};
