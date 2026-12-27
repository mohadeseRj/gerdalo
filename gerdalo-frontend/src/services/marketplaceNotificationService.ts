import apiClient from "@/lib/api-client";

export type MarketplaceNotice = {
  id: string;
  title: string | null;
  path: string | null;
  kind: "announcement" | "seller_approved" | "seller_rejected";
  message: string | null;
  created_at: string;
  read_at: string | null;
};

export type MarketplaceNoticePage = { data: MarketplaceNotice[]; current_page: number; last_page: number };

const endpoint = (locale: string) => `/${locale}/v1/account/notifications`;
const privateRequest = { requiresAuth: true, disable401Redirect: true, cache: "no-store" } as const;

export const marketplaceNotificationService = {
  unread(locale: string, signal: AbortSignal) {
    return apiClient<{ data: { count: number } }>(`${endpoint(locale)}/unread`, { ...privateRequest, signal });
  },
  list(locale: string, page: number, signal: AbortSignal, filter: string) {
    return apiClient<MarketplaceNoticePage>(`${endpoint(locale)}?page=${page}${filter === "all" ? "" : "&filter=" + filter}`, { ...privateRequest, signal });
  },
  readAll(locale: string) {
    return apiClient(`${endpoint(locale)}/read-all`, { ...privateRequest, method: "PUT" });
  },
  read(locale: string, id: string) {
    return apiClient<{ data: { read_at: string } }>(`${endpoint(locale)}/${id}/read`, { ...privateRequest, method: "PUT" });
  },
};
