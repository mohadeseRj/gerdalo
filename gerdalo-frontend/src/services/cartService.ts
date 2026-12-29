import apiClient, { ApiError } from '@/lib/api-client';
import { authService } from '@/services/auth.service';
import { cartProblemKey } from '@/lib/cart-problem';
import type { Design } from './designPackService';
import type { Display } from './priceService';

export type CartText = {
  name: string; slug: string; color: string | null; size: string | null; model: string | null;
  color_key: string | null; size_key: string | null; image: string | null;
  frame: { x: number; y: number; width: number; height: number } | null;
};
export type CartLine = CartText & {
  id: string; kind: 'ready' | 'design' | 'pack' | 'private'; pack_key: string | null; product_id: number | null; variant_id: number; project_id: string | null;
  pages: { index: number; name: string }[]; quantity: number; max: number;
  problem: 'sold_out' | 'stopped' | 'design' | 'price' | null; price_changed: boolean; stock_reduced: boolean; expires_at: string;
  unit?: number; total?: number; original_unit?: number; original_total?: number; display?: Display; saving_percent?: number;
};
/** One pack of the cart, shared by the lines of its model that carry it (D-04). */
export type CartPack = {
  id: number; key: string; line: string; name: string; description: string | null; price: number; product: string;
  urgent: boolean; urgent_fee: number; rush: number | null;
};
export type Cart = {
  packs: CartPack[];
  lines: CartLine[];
  removed: (CartText & { id: string; reason: 'expired' | 'reservation'; quantity: number })[];
  count: number;
  summary: { quantity: number; original: number; discount: number; total: number; packs: number; urgent: number; payable: number };
  reservation: { expires_at: string } | null;
  now: string;
  line?: string; added?: string[]; draft?: string | null; refused?: string; failed?: number;
};

export type ShippingSlot = { key: string; from: string; to: string; full: boolean };
export type ShippingMethod = {
  id: number; kind: 'post' | 'courier'; name: string; cost: number; free_remaining: number | null;
  from: string | null; to: string | null; days: { date: string; closed: boolean; slots: ShippingSlot[] }[];
};
export type Shipping = {
  profile_missing: string[]; address_id: number | null; methods: ShippingMethod[]; method_id: number | null;
  date: string | null; slot: string | null; notice: 'method' | 'slot' | null;
  goods: number; packs: number; urgent: number; shipping: number | null; total: number;
  problem: 'blocked' | 'reservation' | 'profile' | 'address' | 'method' | 'slot' | null;
};

export type CheckoutCode = { code: string; discount: number; problem: string | null };
export type Checkout = {
  shipping: Shipping; packs: CartPack[]; code: CheckoutCode | null; original: number; product_discount: number; payable: number;
  /** Sent back when paying; a different value means something changed and must be confirmed again. */
  quote: string; gateways: { key: string; name: string }[];
};
/** `url` is the gateway page; without it the order needs no payment or its result is already known. */
export type Payment = { order: number; url: string | null };
export type OrderResult = {
  /** Set for a manual order, which is paid through its own link. */
  link: string | null;
  /** The order has a design pack; its contact form and stage follow payment. */
  pack: boolean; design: Design | null;
  id: number; status: string; result: 'paid' | 'failed' | 'unknown' | 'expired' | 'cancelled' | 'mismatch' | 'refund';
  total: number; quote: string; tracking: string | null; gateway: string | null; reserved_until: string | null; now: string;
  delivery: {
    kind: 'post' | 'courier'; name: string; from: string | null; to: string | null; date: string | null;
    slot: { from: string; to: string } | null; reschedule: boolean;
  };
  address: {
    recipient: string; phone: string | null; line: string;
    province: { name?: string; [key: string]: unknown }; city: { name?: string; [key: string]: unknown };
  };
};

const keyName = 'cart-key';

/** The secret of this browser's guest cart; it survives closing the browser. */
function key() {
  let value = localStorage.getItem(keyName);
  if (!value) {
    value = Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(keyName, value);
  }
  return value;
}

function request<T = Cart>(locale: string, path = '', method = 'GET', body?: object) {
  return apiClient<T>('/v1/cart' + path + '?locale=' + locale, {
    method, body: body && JSON.stringify(body), cache: 'no-store', disable401Redirect: true, headers: { 'X-Cart-Key': key() },
    // A request that never answers must end in the retry message, not an endless loading bar.
    signal: AbortSignal.timeout(20000),
  });
}

export const cartService = {
  show: (locale: string) => request(locale),
  merge: (locale: string) => request(locale, '/merge', 'POST'),
  add: (locale: string, item: { product_id: number; variant_id: number; expected: number }) => request(locale, '', 'POST', item),
  quantity: (locale: string, id: string, quantity: number) => request(locale, '/' + id, 'PUT', { quantity }),
  remove: (locale: string, id?: string) => request(locale, id ? '/' + id : '', 'DELETE'),
  addPack: (locale: string, item: {
    variant_id: number; pack_id: number; urgent: boolean; quantity: number; expected: number; expected_pack: number;
  }) => request(locale, '/packs', 'POST', item),
  urgent: (locale: string, id: string, urgent: boolean) => request(locale, '/' + id + '/urgent', 'PUT', { urgent }),
  restore: (locale: string, id?: string) => request(locale, id ? '/' + id + '/restore' : '/restore', 'POST'),
  dismiss: (locale: string, id: string) => request(locale, '/' + id + '/notice', 'DELETE'),
  reserve: (locale: string) => request(locale, '/reserve', 'POST'),
  shipping: (locale: string) => request<Shipping>(locale, '/shipping'),
  selectShipping: (locale: string, choice: { address_id?: number; method_id?: number; date?: string; slot?: string }) =>
    request<Shipping>(locale, '/shipping', 'PUT', choice),
  confirmShipping: (locale: string) => request<Shipping>(locale, '/shipping/confirm', 'POST'),
  checkout: (locale: string) => request<Checkout>(locale, '/checkout'),
  applyCode: (locale: string, code: string) => request<Checkout>(locale, '/checkout/code', 'PUT', { code }),
  removeCode: (locale: string) => request<Checkout>(locale, '/checkout/code', 'DELETE'),
  pay: (locale: string, quote: string, gateway?: string) => request<Payment>(locale, '/checkout/pay', 'POST', { quote, gateway }),
  order: (locale: string, id: number) => request<OrderResult>(locale, '/orders/' + id),
  cancelOrder: (locale: string, id: number) => request<OrderResult>(locale, '/orders/' + id + '/cancel', 'POST'),
  addDesigns: (locale: string, data: { project: string; revision: number; items: { index: number; expected: number }[] }) =>
    request(locale, '/designs', 'POST', { ...data, consent: true }),
  updateDesign: (locale: string, id: string, revision: number, expected: number) =>
    request(locale, '/' + id + '/design', 'PUT', { revision, expected, consent: true }),
  async preview(id: string, page: number) {
    const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
    const response = await fetch(api + '/v1/cart/' + id + '/preview/' + page, {
      cache: 'no-store', headers: { Authorization: 'Bearer ' + authService.getToken() },
    });
    if (!response.ok) throw new ApiError(response.status, 'preview');
    return URL.createObjectURL(await response.blob());
  },
};

/** The message key of a refused or unanswered cart action. */
export function cartProblem(error: unknown) {
  const known = error instanceof ApiError ? error : undefined;
  return cartProblemKey(known?.status, known?.code, navigator.onLine);
}

/** The same for reading the cart, where any refusal only means it could not be loaded. */
export const cartLoadProblem = (error: unknown) =>
  error instanceof ApiError && !error.status ? cartProblem(error) : 'loadError';

export const clock = (milliseconds: number, locale: string) => {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  const two = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', { minimumIntegerDigits: 2 });
  return two.format(Math.floor(seconds / 60)) + ':' + two.format(seconds % 60);
};
