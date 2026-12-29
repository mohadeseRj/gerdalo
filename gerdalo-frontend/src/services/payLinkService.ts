import apiClient from '@/lib/api-client';

export type PayState = 'ready' | 'open' | 'failed' | 'unknown' | 'paid' | 'expired' | 'cancelled' | 'mismatch' | 'refund';
/** Only the goods, the amount and the time: the link opens without an account. */
export type PayLink = {
  state: PayState; total: number; shipping: number; expires_at: string; now: string;
  items: { name: string; color: string | null; size: string | null; image: string | null; quantity: number; total: number }[];
  packs?: { name: string; price: number; urgent_fee: number }[];
  gateways: { key: string; name: string }[];
};

function request<T>(token: string, locale: string, body?: object) {
  return apiClient<T>(`/v1/pay/${encodeURIComponent(token)}?locale=${locale}`, {
    method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), cache: 'no-store',
    publicRequest: true, disable401Redirect: true, signal: AbortSignal.timeout(20000),
  });
}

export const payLinkService = {
  show: (token: string, locale: string) => request<PayLink>(token, locale),
  pay: (token: string, locale: string, gateway?: string) => request<{ url: string | null }>(token, locale, { gateway }),
};
