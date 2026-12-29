import apiClient from '@/lib/api-client';
import type { OrderStatus } from './accountOrdersService';

export type Pack = { id: number; name: string; description: string | null; price: number };
/** Prices of the goods carry no print tariff; `single` is sent back when the line is added. */
export type PackOffers = { packs: Pack[]; rush: number | null; single: number | null; unit: number | null; total: number | null };

export const messengers = ['telegram', 'bale', 'eitaa', 'rubika', 'whatsapp'] as const;
export type Contact = { phone: string; messenger: typeof messengers[number]; handle: string };
/** `open` is false once the order was cancelled; `phone` is the account's verified mobile. */
export type Design = { stage: 'contact' | 'coordination' | 'review' | 'approved'; open: boolean; phone: string; contact: Contact | null };
export type DesignRequest = {
  id: number; status: OrderStatus; total: number; created_at: string; urgent: boolean; design: Design;
  packs: string[];
  /** `previews` are the approved pictures of the line, empty until the design is approved. */
  items: { line: number; name: string; image: string | null; quantity: number; previews: { page: number; name: string }[] }[];
};
export type PrivateProduct = {
  id: number; order: number; name: string; product: string; line: number; previews: { page: number; name: string }[];
  variants: { id: number; color: string | null; size: string | null }[];
};

export const designPacks = {
  offers: (locale: string, variant: number, quantity: number, signal?: AbortSignal) =>
    apiClient<PackOffers>(`/v1/design-packs?variant_id=${variant}&quantity=${quantity}&locale=${locale}`, { signal, cache: 'no-store' }),
  saveContact: (locale: string, order: number, contact: Contact) =>
    apiClient<{ design: Design }>(`/${locale}/v1/account/orders/${order}/design-contact`, {
      method: 'POST', requiresAuth: true, disable401Redirect: true, body: JSON.stringify(contact),
    }),
  privateProducts: (locale: string, signal?: AbortSignal) =>
    apiClient<{ data: PrivateProduct[] }>(`/${locale}/v1/account/private-products`, { requiresAuth: true, signal, cache: 'no-store' }),
  orderPrivate: (locale: string, job: number, variant: number, request: string) =>
    apiClient<{ added: number }>(`/${locale}/v1/account/private-products/${job}/cart`, {
      method: 'POST', requiresAuth: true, body: JSON.stringify({ variant_id: variant, request_id: request }),
    }),
  requests: (locale: string, page: number, signal: AbortSignal) =>
    apiClient<{ data: DesignRequest[]; current_page: number; last_page: number }>(`/${locale}/v1/account/design-requests?page=${page}`, {
      requiresAuth: true, signal, cache: 'no-store', disable401Redirect: true,
    }),
};
