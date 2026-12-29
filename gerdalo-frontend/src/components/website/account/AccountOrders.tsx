"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Chip, Divider, Pagination, Paper, Stack, Tab, Typography } from "@mui/material";
import TabContext from "@mui/lab/TabContext";
import TabList from "@mui/lab/TabList";
import TabPanel from "@mui/lab/TabPanel";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import apiClient from "@/lib/api-client";
import { Link } from "@/i18n/routing";
import { useAuth } from "@/contexts/AuthContext";
import { formatProductPrice } from "@/lib/product-format";

const orderTabs = ["all", "current", "shipped", "cancelled"] as const;
type OrderTab = typeof orderTabs[number];

type Order = {
  id: number;
  status: "pending_payment" | "checking_payment" | "finance_review" | "paid" | "processing" | "needs_revision" | "preparing" | "shipped" | "delivered"
    | "cancelled" | "refund_due" | "refunded";
  total_toman: number;
  created_at: string | null;
  tracking_code: string | null;
  delivery_question: boolean;
};

type OrdersPage = { data: Order[]; current_page: number; last_page: number };

function OrderList({ tab }: { tab: OrderTab }) {
  const t = useTranslations("common.accountOrders");
  const locale = useLocale();
  const format = useFormatter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<OrdersPage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [sending, setSending] = useState(0);
  const [actionError, setActionError] = useState(0);

  async function answer(order: number, received: boolean) {
    setSending(order);
    setActionError(0);
    try {
      await apiClient(`/${locale}/v1/account/orders/${order}/delivery`, {
        method: "POST", requiresAuth: true, body: JSON.stringify({ received }),
      });
    } catch {
      setActionError(order);
    } finally {
      // The list is read again either way: the team may have recorded the delivery meanwhile.
      setSending(0);
      setRetry((count) => count + 1);
    }
  }

  useEffect(() => {
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ tab, page: String(page) });
    apiClient<OrdersPage>(`/${locale}/v1/account/orders?${params}`, {
      requiresAuth: true, signal: abort.signal, cache: "no-store", disable401Redirect: true,
    }).then((orders) => {
      if (abort.signal.aborted) return;
      if (page > orders.last_page) setPage(orders.last_page);
      else setResult(orders);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, tab, page, locale, retry]);

  if (failed || (!loading && !userId)) {
    return (
      <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
        {t("error")}
      </Alert>
    );
  }
  if (!result) return <Typography role="status">{t("loading")}</Typography>;
  if (!result.data.length) return <Typography color="text.secondary">{t(`empty.${tab}`)}</Typography>;

  return (
    <Stack spacing={2.5}>
      <Stack component="ul" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
        {result.data.map((order) => (
          <Paper key={order.id} component="li" variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1.5}>
              <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
                <Typography component="h2" fontWeight={700}>{t("orderNumber", { number: format.number(order.id, { useGrouping: false }) })}</Typography>
                <Chip size="small" variant="outlined" label={t(`statuses.${order.status}`)} />
              </Stack>
              <Divider />
              <Stack direction="row" useFlexGap gap={1.5} flexWrap="wrap" justifyContent="space-between">
                {order.created_at && <Typography variant="body2" color="text.secondary" component="time" dateTime={order.created_at}>
                  {format.dateTime(new Date(order.created_at), { dateStyle: "medium", timeZone: "Asia/Tehran" })}
                </Typography>}
                <Typography variant="body2" fontWeight={700}>{t("total", { amount: formatProductPrice(order.total_toman, locale) })}</Typography>
              </Stack>
              {order.tracking_code && <Typography variant="body2">{t("tracking")} <bdi>{order.tracking_code}</bdi></Typography>}
              {actionError === order.id && <Alert severity="error">{t("actionError")}</Alert>}
              {order.delivery_question && <Typography variant="body2" fontWeight={700}>{t("arrivedQuestion")}</Typography>}
              {order.status === "shipped" && <Stack direction="row" gap={1} flexWrap="wrap">
                <Button size="small" variant="contained" disabled={sending === order.id} onClick={() => void answer(order.id, true)}>
                  {order.delivery_question ? t("arrivedYes") : t("received")}
                </Button>
                {order.delivery_question && <Button size="small" variant="outlined" disabled={sending === order.id}
                  onClick={() => void answer(order.id, false)}>{t("arrivedNo")}</Button>}
              </Stack>}
              {/* Unfinished payments can be looked at, paid again or checked from here (F-263). */}
              {["pending_payment", "checking_payment", "finance_review", "refund_due"].includes(order.status) && (
                <Button component={Link} href={`/checkout/result?order=${order.id}`} size="small" variant="outlined" sx={{ alignSelf: "flex-start" }}>
                  {t("view")}
                </Button>
              )}
            </Stack>
          </Paper>
        ))}
      </Stack>
      {result.last_page > 1 && <Pagination count={result.last_page} page={result.current_page}
        onChange={(_, selected) => { setResult(undefined); setPage(selected); }} />}
    </Stack>
  );
}

export default function AccountOrders() {
  const t = useTranslations("common.accountOrders");
  const [tab, setTab] = useState<OrderTab>("all");

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <TabContext value={tab}>
          <TabList aria-label={t("title")} variant="scrollable" scrollButtons="auto"
            onChange={(_, next: OrderTab) => setTab(next)} sx={{ borderBottom: 1, borderColor: "divider" }}>
            {orderTabs.map((item) => <Tab key={item} value={item} label={t(`tabs.${item}`)} sx={{ minWidth: { xs: 0, sm: 90 } }} />)}
          </TabList>
          {orderTabs.map((item) => (
            <TabPanel key={item} value={item} sx={{ p: 0 }}>
              <OrderList tab={item} />
            </TabPanel>
          ))}
        </TabContext>
      </Stack>
    </Paper>
  );
}
