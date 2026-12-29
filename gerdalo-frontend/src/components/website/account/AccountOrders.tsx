"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Alert, Box, Button, Chip, Divider, Pagination, Paper, Stack, Tab, TextField, Typography } from "@mui/material";
import TabContext from "@mui/lab/TabContext";
import TabList from "@mui/lab/TabList";
import TabPanel from "@mui/lab/TabPanel";
import { useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "@/i18n/routing";
import { normalizeNumber } from "@/lib/marketplace-format";
import { productImageUrl } from "@/lib/product-format";
import { accountOrders, type OrderRow } from "@/services/accountOrdersService";
import DesignStep from "@/components/website/design/DesignStep";
import type { Design } from "@/services/designPackService";
import ReorderButton from "./orders/ReorderButton";
import { useOrderFormat } from "./orders/useOrderFormat";

const orderTabs = ["current", "delivered", "cancelled", "payments"] as const;
type AccountTab = typeof orderTabs[number];

/** Reads one page of a private list again whenever its address or `retry` changes. */
function usePage<T extends { current_page: number; last_page: number }>(load: (page: number, signal: AbortSignal) => Promise<T>, key: string) {
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => { setPage(1); setResult(undefined); }, [key]);
  useEffect(() => {
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    load(page, abort.signal).then((next) => {
      if (abort.signal.aborted) return;
      if (page > next.last_page) setPage(next.last_page);
      else setResult(next);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, page, key, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  return {
    result, failed: failed || (!loading && !userId), canRetry: !!userId,
    reload: () => setRetry((count) => count + 1),
    select: (next: number) => { setResult(undefined); setPage(next); },
  };
}

function Pages({ result, select }: { result: { current_page: number; last_page: number }; select: (page: number) => void }) {
  return result.last_page > 1 ? <Pagination count={result.last_page} page={result.current_page} onChange={(_, page) => select(page)} /> : null;
}

function OrderCard({ order, reload }: { order: OrderRow; reload: () => void }) {
  const t = useTranslations("common.accountOrders");
  const packText = useTranslations("common.designPacks");
  const format = useOrderFormat();
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const api = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
  const page = `/account/orders/${order.id}`;
  // The list only names the step; the form reads the order for the mobile it offers.
  const [design, setDesign] = useState<Design | null>(null);
  useEffect(() => {
    if (!order.design_stage) return;
    const abort = new AbortController();
    accountOrders.show(format.locale, order.id, abort.signal).then((next) => setDesign(next.design)).catch(() => undefined);
    return () => abort.abort();
  }, [order.id, order.design_stage, order.status, format.locale]);

  async function answer(received: boolean) {
    setSending(true);
    setFailed(false);
    try {
      await accountOrders.delivery(format.locale, order.id, received);
    } catch {
      setFailed(true);
    } finally {
      // The list is read again either way: the team may have recorded the delivery meanwhile.
      setSending(false);
      reload();
    }
  }

  const link = (href: string, label: string) => <Button component={Link} href={href} size="small" variant="contained">{t(label)}</Button>;
  // One main button that fits the status (F-304).
  const main = () => {
    if (!order.detail) return null;
    switch (order.status) {
      case "pending_payment": return link(`/checkout/result?order=${order.id}`, "payAgain");
      case "needs_revision": return link(page, "fixDesign");
      case "preparing": return link(`/contact?order=${order.id}`, "contact");
      case "shipped": return <Button size="small" variant="contained" disabled={sending} onClick={() => void answer(true)}>
        {order.delivery_question ? t("arrivedYes") : t("received")}
      </Button>;
      case "delivered":
      case "cancelled":
      case "refunded": return <ReorderButton order={order.id} />;
      case "refund_due": return link(page, "refundState");
      default: return link(page, "details");
    }
  };
  const detailsIsMain = ["paid", "processing", "checking_payment", "finance_review"].includes(order.status);

  return (
    <Paper component="li" variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1.5}>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
          <Typography component="h2" fontWeight={700}>{t("orderNumber", { number: format.number(order.id) })}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {order.design_stage && <Chip size="small" label={packText("custom")} />}
            <Chip size="small" variant="outlined" label={t(`statuses.${order.status}`)} />
          </Stack>
        </Stack>
        {design?.open && <DesignStep order={order.id} design={design} onSaved={reload} />}
        <Divider />
        <Stack direction="row" useFlexGap gap={1.5} flexWrap="wrap" justifyContent="space-between" alignItems="center">
          <Stack direction="row" gap={1}>
            {order.images.map((image, index) => {
              const source = productImageUrl(image.url, api);
              return <Box key={index} sx={{ width: 48, height: 48, bgcolor: "var(--paper-100)", borderRadius: "var(--radius-sm)", overflow: "hidden" }}>
                {source && <Box component="img" src={source} alt={image.name} sx={{ width: "100%", height: "100%", objectFit: "contain" }} />}
              </Box>;
            })}
          </Stack>
          <Stack alignItems="flex-end">
            {order.created_at && <Typography variant="body2" color="text.secondary" component="time" dateTime={order.created_at}>
              {format.date(order.created_at)}
            </Typography>}
            <Typography variant="body2" fontWeight={700}>{format.money(order.total_toman)}</Typography>
          </Stack>
        </Stack>
        {order.tracking_code && <Typography variant="body2">{t("tracking")} <bdi>{order.tracking_code}</bdi></Typography>}
        {failed && <Alert severity="error">{t("actionError")}</Alert>}
        {order.delivery_question && <Typography variant="body2" fontWeight={700}>{t("arrivedQuestion")}</Typography>}
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="flex-start">
          {main()}
          {order.delivery_question && <Button size="small" variant="outlined" disabled={sending}
            onClick={() => void answer(false)}>{t("arrivedNo")}</Button>}
          {order.detail && !detailsIsMain && order.status !== "needs_revision" && order.status !== "refund_due" &&
            <Button component={Link} href={page} size="small" variant="outlined">{t("details")}</Button>}
        </Stack>
      </Stack>
    </Paper>
  );
}

function OrderList({ tab }: { tab: Exclude<AccountTab, "payments"> }) {
  const t = useTranslations("common.accountOrders");
  const { locale } = useOrderFormat();
  const [typed, setTyped] = useState("");
  const [number, setNumber] = useState("");
  const { result, failed, canRetry, reload, select } = usePage((page, signal) => {
    const query = new URLSearchParams({ tab, page: String(page) });
    if (number) query.set("number", number);
    return accountOrders.list(locale, query, signal);
  }, `${tab}:${locale}:${number}`);

  function search(event: FormEvent) {
    event.preventDefault();
    const value = normalizeNumber(typed).replace(/\D/g, "").slice(0, 12);
    setTyped(value);
    setNumber(Number(value) ? value : "");
  }

  return (
    <Stack spacing={2.5}>
      <Stack component="form" role="search" direction="row" gap={1} onSubmit={search}>
        <TextField size="small" label={t("search")} value={typed} slotProps={{ htmlInput: { inputMode: "numeric", maxLength: 12 } }}
          onChange={(event) => { setTyped(event.target.value); if (!event.target.value) setNumber(""); }} />
        <Button type="submit" variant="outlined">{t("searchButton")}</Button>
      </Stack>
      {failed ? <Alert severity="error" action={canRetry && <Button onClick={reload}>{t("retry")}</Button>}>{t("error")}</Alert>
        : !result ? <Typography role="status">{t("loading")}</Typography>
          : !result.data.length ? <Typography color="text.secondary">{number ? t("notFound") : t(`empty.${tab}`)}</Typography>
            : <>
              <Stack component="ul" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
                {result.data.map((order) => <OrderCard key={order.id} order={order} reload={reload} />)}
              </Stack>
              <Pages result={result} select={select} />
            </>}
    </Stack>
  );
}

/** Every try to pay, with the order it belongs to (F-306). */
function Payments() {
  const t = useTranslations("common.accountOrders");
  const format = useOrderFormat();
  const { result, failed, canRetry, reload, select } = usePage(
    (page, signal) => accountOrders.payments(format.locale, page, signal), format.locale);

  if (failed) return <Alert severity="error" action={canRetry && <Button onClick={reload}>{t("retry")}</Button>}>{t("error")}</Alert>;
  if (!result) return <Typography role="status">{t("loading")}</Typography>;
  if (!result.data.length) return <Typography color="text.secondary">{t("empty.payments")}</Typography>;

  return (
    <Stack spacing={2.5}>
      <Stack component="ul" spacing={2} sx={{ listStyle: "none", m: 0, p: 0 }}>
        {result.data.map((payment) => (
          <Paper key={payment.id} component="li" variant="outlined" sx={{ p: 2 }}>
            <Stack spacing={1}>
              <Stack direction="row" gap={1} flexWrap="wrap" justifyContent="space-between" alignItems="center">
                <Typography component="h2" fontWeight={700}>{format.money(payment.amount)}</Typography>
                <Chip size="small" variant="outlined" label={t(`results.${payment.result}`)} />
              </Stack>
              <Typography variant="body2">{t("transaction")} <bdi>{payment.reference ?? format.number(payment.id)}</bdi>
                {payment.tracking && <> · {t("trackingNumber")} <bdi>{payment.tracking}</bdi></>}</Typography>
              <Typography variant="body2" color="text.secondary">{format.date(payment.at, true)} · {payment.gateway}</Typography>
              <Button component={Link} href={`/account/orders/${payment.order}`} size="small" variant="outlined" sx={{ alignSelf: "flex-start" }}>
                {t("orderNumber", { number: format.number(payment.order) })}
              </Button>
            </Stack>
          </Paper>
        ))}
      </Stack>
      <Pages result={result} select={select} />
    </Stack>
  );
}

export default function AccountOrders() {
  const t = useTranslations("common.accountOrders");
  const [tab, setTab] = useState<AccountTab>("current");

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <TabContext value={tab}>
          <TabList aria-label={t("title")} variant="scrollable" scrollButtons="auto"
            onChange={(_, next: AccountTab) => setTab(next)} sx={{ borderBottom: 1, borderColor: "divider" }}>
            {orderTabs.map((item) => <Tab key={item} value={item} label={t(`tabs.${item}`)} sx={{ minWidth: { xs: 0, sm: 90 } }} />)}
          </TabList>
          {orderTabs.map((item) => (
            <TabPanel key={item} value={item} sx={{ p: 0 }}>
              {item === "payments" ? <Payments /> : <OrderList tab={item} />}
            </TabPanel>
          ))}
        </TabContext>
      </Stack>
    </Paper>
  );
}
