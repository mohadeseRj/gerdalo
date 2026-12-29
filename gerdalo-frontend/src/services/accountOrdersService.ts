import apiClient from '@/lib/api-client';
import { authService } from '@/services/auth.service';
import { ApiError } from '@/lib/api-client';
import type { Design } from './designPackService';

export type OrderStatus = 'pending_payment' | 'checking_payment' | 'finance_review' | 'paid' | 'processing' | 'needs_revision'
  | 'preparing' | 'shipped' | 'delivered' | 'cancelled' | 'refund_due' | 'refunded';

export type OrderRow = {
  id: number; status: OrderStatus; total_toman: number; created_at: string | null; tracking_code: string | null;
  payment: 'paid' | 'unpaid' | 'checking' | 'review' | 'refund_due' | 'refunded';
  delivery_question: boolean; detail: boolean; design_stage: Design['stage'] | null; images: { url: string | null; name: string }[];
};
export type Attempt = {
  id: number; gateway: string; amount: number; result: string; reference: string | null; tracking: string | null; at: string;
};
type Place = { name?: string; [key: string]: unknown } | null;
export type OrderLine = {
  id: number; name: string; color: string | null; size: string | null; model: string | null; image: string | null;
  quantity: number; unit: number; original: number; total: number; project: string | null;
  previews: { page: number; name: string }[];
};
export type OrderPage = {
  id: number; status: OrderStatus; total: number; created_at: string;
  steps: { key: 'paid' | 'processing' | 'preparing' | 'shipped' | 'delivered'; at: string | null }[];
  revision: { reason: string; deadline: string | null } | null;
  delivery: {
    kind: 'post' | 'courier'; name: string; from: string | null; to: string | null; date: string | null;
    slot: { from: string; to: string } | null; slot_full: boolean; rescheduled: boolean;
  };
  tracking: string | null; delivery_question: boolean; not_received: boolean;
  lines: OrderLine[];
  recipient: { name: string; phone: string | null };
  address: { province: Place; city: Place; line: string | null; postal_code: string | null; plate: string | null; unit: string | null };
  amounts: { goods: number; original: number; product_discount: number; code_discount: number; shipping: number; payable: number; code: string | null };
  payments: Attempt[];
  cancel: { paid: number; fee: number; refund: number } | null;
  pack: boolean; design: Design | null; packs: { name: string; price: number; urgent_fee: number }[];
  refund: { status: OrderStatus; paid: number; fee: number; amount: number; date: string | null; reference: string | null } | null;
  can_reorder: boolean; can_review: boolean;
};
export type Reorder = { added: number; unavailable: { name: string; reason: 'stock' | 'design' | 'stopped' | 'custom' }[] };
export const cancelReasons = ['changed_mind', 'mistake', 'late', 'other'] as const;

const get = <T>(path: string, locale: string, signal?: AbortSignal) =>
  apiClient<T>(`/${locale}/v1/account${path}`, { requiresAuth: true, signal, cache: 'no-store', disable401Redirect: true });
const post = <T = { status: OrderStatus }>(path: string, locale: string, body?: object) =>
  apiClient<T>(`/${locale}/v1/account${path}`, { method: 'POST', requiresAuth: true, body: body && JSON.stringify(body) });

export const accountOrders = {
  list: (locale: string, query: URLSearchParams, signal: AbortSignal) =>
    get<{ data: OrderRow[]; current_page: number; last_page: number; total: number }>(`/orders?${query}`, locale, signal),
  payments: (locale: string, page: number, signal: AbortSignal) =>
    get<{ data: (Attempt & { order: number })[]; current_page: number; last_page: number }>(`/payments?page=${page}`, locale, signal),
  show: (locale: string, id: number, signal?: AbortSignal) => get<OrderPage>(`/orders/${id}`, locale, signal),
  cancel: (locale: string, id: number, data: { reason: string; note?: string; fee: number }) => post(`/orders/${id}/cancel`, locale, data),
  delivery: (locale: string, id: number, received: boolean) => post(`/orders/${id}/delivery`, locale, { received }),
  revision: (locale: string, id: number) => post(`/orders/${id}/revision`, locale),
  reorder: (locale: string, id: number, request: string) => post<Reorder>(`/orders/${id}/reorder`, locale, { request_id: request }),
  async preview(locale: string, order: number, line: number, page: number, signal: AbortSignal) {
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
    const response = await fetch(`${api}/${locale}/v1/account/orders/${order}/lines/${line}/preview/${page}`, {
      cache: 'no-store', signal, headers: { Authorization: 'Bearer ' + authService.getToken() },
    });
    if (!response.ok) throw new ApiError(response.status, 'preview');
    return URL.createObjectURL(await response.blob());
  },
};

/** The message key of a refused revision. */
export const revisionProblem = (error: unknown) => {
  const code = error instanceof ApiError ? error.code : undefined;
  return code && ['unchanged', 'approval', 'variant', 'price', 'design', 'order_changed'].includes(code) ? code : 'failed';
};
