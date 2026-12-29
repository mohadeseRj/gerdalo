import apiClient from '@/lib/api-client';
import type { OrderStatus } from './accountOrdersService';

export type Pack = { id: number; name: string; description: string | null; price: number };
/** Prices of the goods carry no print tariff; `single` is sent back when the line is added. */
export type PackOffers = { packs: Pack[]; rush: number | null; single: number | null; unit: number | null; total: number | null };

export const messengers = ['telegram', 'bale', 'eitaa', 'rubika', 'whatsapp'] as const;
export type Contact = { phone: string; messenger: typeof messengers[number]; handle: string };
/** `open` is false once the order was cancelled; `phone` is the account's verified mobile. */
export type Design = { stage: 'contact' | 'coordination'; open: boolean; phone: string; contact: Contact | null };
export type DesignRequest = {
  id: number; status: OrderStatus; total: number; created_at: string; urgent: boolean; design: Design;
  packs: string[]; items: { name: string; image: string | null; quantity: number }[];
};

export const designPacks = {
  offers: (locale: string, variant: number, quantity: number, signal?: AbortSignal) =>
    apiClient<PackOffers>(`/v1/design-packs?variant_id=${variant}&quantity=${quantity}&locale=${locale}`, { signal, cache: 'no-store' }),
  saveContact: (locale: string, order: number, contact: Contact) =>
    apiClient<{ design: Design }>(`/${locale}/v1/account/orders/${order}/design-contact`, {
      method: 'POST', requiresAuth: true, disable401Redirect: true, body: JSON.stringify(contact),
    }),
  requests: (locale: string, page: number, signal: AbortSignal) =>
    apiClient<{ data: DesignRequest[]; current_page: number; last_page: number }>(`/${locale}/v1/account/design-requests?page=${page}`, {
      requiresAuth: true, signal, cache: 'no-store', disable401Redirect: true,
    }),
};
