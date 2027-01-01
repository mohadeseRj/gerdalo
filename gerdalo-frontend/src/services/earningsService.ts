import apiClient from "@/lib/api-client";

export type EarningStatus = "pending" | "available" | "settling" | "paid" | "reversed";
export type PayoutStatus = "pending" | "transferring" | "paid" | "rejected" | "cancelled";
export type EarningRow = {
  id: number; kind: "sale" | "fee"; order: number; job: number | null; at: string; name: string | null;
  product: Record<string, { name?: string; color?: string | null; size?: string | null }> | null;
  quantity: number; share: number; shown: number | null; debt: number; status: EarningStatus;
  hold: "copyright" | "review" | null; hold_reason: string | null;
};
export type Bank = { iban: string; card: string; holder: string };
export type Payout = {
  id: number; amount: number; status: PayoutStatus; reason: string | null; date: string | null; tracking: string | null; at: string; iban: string;
};
export type Earnings = {
  balances: { pending: number; available: number; settling: number; paid: number; owed: number };
  debt: { initial: number; remaining: number; deducted: number; waived: number } | null;
  payout: { minimum: number | null; blocked: "open" | "bank_change" | "no_bank" | "no_minimum" | "below_minimum" | null };
  bank: Bank | null; bank_change: Bank | null; bank_rejected: string | null;
  payouts: Payout[];
  adjustments: { id: number; type: "adjust" | "waive" | "recover"; amount: number; reason: string | null; at: string }[];
  rows: { data: EarningRow[]; current_page: number; last_page: number; total: number };
  access_stopped: boolean;
};

const base = (locale: string) => `/${locale}/v1/designer`;
const auth = { requiresAuth: true, cache: "no-store" as const };
const send = <T>(path: string, method: string, body?: object) =>
  apiClient<T>(path, { ...auth, method, ...(body ? { body: JSON.stringify(body) } : {}) });

export const earnings = {
  get: (locale: string, page = 1, signal?: AbortSignal) => apiClient<Earnings>(`${base(locale)}/earnings?page=${page}`, { ...auth, signal }),
  request: (locale: string, amount: number) => send(`${base(locale)}/earnings/payouts`, "POST", { amount }),
  cancel: (locale: string, id: number) => send(`${base(locale)}/earnings/payouts/${id}`, "DELETE"),
  code: (locale: string) => send<{ length: number; resend: number; demo_code?: string }>(`${base(locale)}/earnings/bank/code`, "POST"),
  bank: (locale: string, body: Bank & { code: string }) => send(`${base(locale)}/earnings/bank`, "POST", body),
  stopState: (locale: string) => send<{ requested_at: string | null }>(`${base(locale)}/stop-request`, "GET"),
  stop: (locale: string, note: string) => send<{ requested_at: string | null }>(`${base(locale)}/stop-request`, "POST", { note }),
};
