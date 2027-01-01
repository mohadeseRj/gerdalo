import { ApiError } from "@/lib/api-client";
import panelMessages from "@/dictionaries/fa/panel.json";

export const endpoint = "/v1/admin/orders";

export const number = new Intl.NumberFormat("fa-IR");
export const plain = new Intl.NumberFormat("fa-IR", { useGrouping: false });
export const date = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Tehran" }).format(new Date(value));
export const day = (value: string) =>
  new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeZone: "Asia/Tehran" }).format(new Date(`${value.slice(0, 10)}T12:00:00+03:30`));

export const statuses: Record<string, string> = {
  pending_payment: panelMessages.shared.pending_payment, checking_payment: panelMessages.shared.checking_payment, finance_review: panelMessages.shared.finance_review,
  paid: panelMessages.shared.paid, processing: panelMessages.shared.processing, needs_revision: panelMessages.shared.needs_revision, preparing: panelMessages.shared.preparing,
  shipped: panelMessages.shared.shipped, delivered: panelMessages.shared.delivered, cancelled: panelMessages.shared.cancelled, refund_due: panelMessages.shared.refund_due, refunded: panelMessages.shared.refunded,
};

/** The one next step of each status (F-378). */
export const nextActions: Record<string, { action: string; label: string } | undefined> = {
  paid: { action: "start", label: panelMessages.shared.label },
  processing: { action: "approve", label: panelMessages.shared.label2 },
  preparing: { action: "ship", label: panelMessages.shared.label3 },
  shipped: { action: "deliver", label: panelMessages.shared.label4 },
};

export const failure = (error: unknown): string => {
  if (!(error instanceof ApiError)) return panelMessages.shared.failed;
  if (!error.status) return panelMessages.shared.failure;
  if (error.status === 403) return panelMessages.shared.failure2;
  if (error.code === "order_changed") {
    const now = (error.data as { status?: string } | undefined)?.status;
    return now ? panelMessages.shared.currentStatus.replace("{status}", () => statuses[now] ?? now) : panelMessages.shared.failure3;
  }
  return Object.values(error.errors ?? {})[0]?.[0] ?? panelMessages.shared.failed;
};
