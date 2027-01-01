import { ApiError } from "@/lib/api-client";

export const endpoint = "/v1/admin/orders";

export const number = new Intl.NumberFormat("fa-IR");
export const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
export const date = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(value));
export const day = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(`${value.slice(0, 10)}T12:00:00+03:30`));

export const statuses: Record<string, string> = {
  pending_payment: "در انتظار پرداخت", checking_payment: "در حال بررسی پرداخت", finance_review: "نیازمند بررسی مالی",
  paid: "پرداخت‌شده", processing: "در حال پردازش", needs_revision: "نیازمند اصلاح طرح", preparing: "در حال آماده‌سازی",
  shipped: "ارسال‌شده", delivered: "تحویل‌شده", cancelled: "لغوشده", refund_due: "در انتظار بازگشت وجه", refunded: "وجه بازگشت داده شد",
};

/** The one next step of each status (F-378). */
export const nextActions: Record<string, { action: string; label: string } | undefined> = {
  paid: { action: "start", label: "شروع بررسی" },
  processing: { action: "approve", label: "تایید برای چاپ" },
  preparing: { action: "ship", label: "ثبت ارسال" },
  shipped: { action: "deliver", label: "تحویل شد" },
};

export const failure = (error: unknown): string => {
  if (!(error instanceof ApiError)) return "انجام نشد. دوباره تلاش کنید.";
  if (!error.status) return "اتصال اینترنت قطع شده است. دوباره تلاش کنید.";
  if (error.status === 403) return "به این بخش دسترسی نداری";
  if (error.code === "order_changed") {
    const now = (error.data as { status?: string } | undefined)?.status;
    return `وضعیت سفارش تغییر کرده است${now ? `: اکنون «${statuses[now] ?? now}»` : ""}.`;
  }
  return Object.values(error.errors ?? {})[0]?.[0] ?? "انجام نشد. دوباره تلاش کنید.";
};
