"use client";

import { Alert, Button, Chip, Dialog, DialogActions, DialogContent, Paper, Skeleton, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import DesignContactForm from "@/components/website/design/DesignContactForm";
import { request, type Project } from "@/components/website/editor/projects";
import { useAuth } from "@/contexts/AuthContext";
import { Link } from "@/i18n/routing";
import { accountHome, type Waiting } from "@/services/accountHomeService";
import { accountOrders, type OrderRow } from "@/services/accountOrdersService";
import type { Design } from "@/services/designPackService";
import { useOrderFormat } from "../orders/useOrderFormat";

/** One section of the dashboard: it loads, fails and is tried again on its own (F-329). */
function useSection<T>(load: (signal: AbortSignal) => Promise<T>) {
  const { user, loading } = useAuth();
  const [data, setData] = useState<T>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const userId = user?.id;

  useEffect(() => {
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    load(abort.signal).then((next) => { if (!abort.signal.aborted) setData(next); })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [load, userId, loading, retry]);

  return { data, failed, reload: useCallback(() => setRetry((count) => count + 1), []) };
}

function Section({ title, state, error, children }: {
  title: string; state: { data: unknown; failed: boolean; reload: () => void }; error: string; children: ReactNode;
}) {
  const t = useTranslations("common.accountHome");
  return (
    <Stack component="section" spacing={1.5}>
      <Typography component="h2" variant="h6" fontWeight={800}>{title}</Typography>
      {state.failed ? <Alert severity="error" action={<Button variant="text" onClick={state.reload}>{t("retry")}</Button>}>{error}</Alert>
        : state.data === undefined ? <Skeleton variant="rounded" height={88} aria-label={t("loading")} /> : children}
    </Stack>
  );
}

function WaitingRow({ item, onDone }: { item: Waiting; onDone: () => void }) {
  const t = useTranslations("common.accountHome");
  const fields = useTranslations("common.marketplaceProfile.fields");
  const packs = useTranslations("common.designPacks");
  const format = useOrderFormat();
  const [design, setDesign] = useState<Design>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const order = "order" in item ? item.order : 0;

  const values = {
    number: order ? format.number(order) : "",
    fields: item.kind === "profile" ? item.fields.map((field) => fields(field)).join(format.locale === "fa" ? "، " : ", ") : "",
  };
  const href = item.kind === "payment" ? `/checkout/result?order=${order}`
    : item.kind === "revision" ? (item.project ? `/editor/?project=${item.project}&order=${order}` : `/account/orders/${order}`)
    : item.kind === "seller" ? "/designer-request/?form=1" : "/account/profile/";

  /** The contact form of that order, opened right here (F-298). */
  async function openContact() {
    setBusy(true);
    setFailed(false);
    try {
      const { design: next } = await accountOrders.show(format.locale, order);
      if (next?.stage === "contact" && next.open) setDesign(next);
      else onDone();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper component="li" variant="outlined" sx={{ p: 2 }}>
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} justifyContent="space-between">
        <Typography sx={{ overflowWrap: "anywhere" }}>{t(`waiting.${item.kind}`, values)}</Typography>
        <Button variant="contained" size="small" sx={{ alignSelf: "flex-start", flexShrink: 0 }} disabled={busy}
          {...(item.kind === "contact" ? { onClick: () => void openContact() } : { component: Link, href })}>
          {t(`actions.${item.kind}`)}
        </Button>
      </Stack>
      {failed && <Alert severity="error" sx={{ mt: 1 }}>{t("ordersError")}</Alert>}
      <Dialog open={!!design} onClose={() => setDesign(undefined)} fullWidth maxWidth="xs">
        <DialogContent>
          {design && <DesignContactForm order={order} design={design} onSaved={() => { setDesign(undefined); onDone(); }} />}
        </DialogContent>
        <DialogActions><Button variant="text" onClick={() => setDesign(undefined)}>{packs("close")}</Button></DialogActions>
      </Dialog>
    </Paper>
  );
}

function RecentOrder({ order }: { order: OrderRow }) {
  const t = useTranslations("common.accountHome");
  const orders = useTranslations("common.accountOrders");
  const format = useOrderFormat();
  return (
    <Paper component="li" variant="outlined" sx={{ p: 2 }}>
      <Stack spacing={1}>
        <Stack direction="row" justifyContent="space-between" gap={1} flexWrap="wrap">
          <Typography fontWeight={700} {...(order.detail ? { component: Link, href: `/account/orders/${order.id}`, color: "inherit" } : {})}>
            {orders("orderNumber", { number: format.number(order.id) })}
          </Typography>
          {order.created_at && <Typography variant="body2" color="text.secondary">{format.date(order.created_at)}</Typography>}
        </Stack>
        <Typography variant="body2">{format.money(order.total_toman)}</Typography>
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Chip size="small" variant="outlined" label={t("paymentLabel", { value: t(`payment.${order.payment}`) })} />
          <Chip size="small" label={t("statusLabel", { value: orders(`statuses.${order.status}`) })} />
        </Stack>
      </Stack>
    </Paper>
  );
}

const list = { listStyle: "none", m: 0, p: 0 } as const;

export default function Dashboard() {
  const t = useTranslations("common.accountHome");
  const editor = useTranslations("common.editor");
  const format = useOrderFormat();
  const { locale } = format;

  const waiting = useSection(useCallback((signal: AbortSignal) => accountHome.waiting(locale, signal).then((r) => r.data), [locale]));
  const orders = useSection(useCallback((signal: AbortSignal) => accountOrders.list(locale, new URLSearchParams({ page: "1" }), signal), [locale]));
  const drafts = useSection(useCallback(() => request<Project[]>(), []));
  // A new buyer sees one welcome instead of empty lists (F-300).
  const fresh = orders.data?.total === 0 && drafts.data?.length === 0;
  const left = (expires: string) => Math.max(0, Math.ceil((new Date(expires.replace(" ", "T") + "Z").getTime() - Date.now()) / 3600000));

  return (
    <Stack spacing={4}>
      <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>

      {/* Nothing waiting hides the section altogether (F-298). */}
      {(waiting.failed || !!waiting.data?.length) && (
        <Section title={t("waitingTitle")} state={waiting} error={t("waitingError")}>
          <Stack component="ul" spacing={1.5} sx={list}>
            {waiting.data?.map((item) => (
              <WaitingRow key={`${item.kind}-${"order" in item ? item.order : ""}`} item={item} onDone={waiting.reload} />
            ))}
          </Stack>
        </Section>
      )}

      {fresh ? (
        <Paper variant="outlined" sx={{ p: { xs: 2.5, md: 4 }, textAlign: "center" }}>
          <Stack spacing={2} alignItems="center">
            <Typography component="h2" variant="h6" fontWeight={800}>{t("welcomeTitle")}</Typography>
            <Typography color="text.secondary">{t("welcomeText")}</Typography>
            <Stack direction={{ xs: "column", sm: "row" }} gap={1.5}>
              <Button component={Link} href="/products/" variant="contained">{t("seeProducts")}</Button>
              <Button component={Link} href="/editor/" variant="outlined">{t("startDesign")}</Button>
            </Stack>
          </Stack>
        </Paper>
      ) : (
        <>
          {orders.data?.total !== 0 && (
            <Section title={t("recentTitle")} state={orders} error={t("ordersError")}>
              <Stack component="ul" spacing={1.5} sx={list}>
                {orders.data?.data.slice(0, 3).map((order) => <RecentOrder key={order.id} order={order} />)}
              </Stack>
              <Button component={Link} href="/account/orders/" variant="outlined" sx={{ alignSelf: "flex-start" }}>
                {t("allOrders", { count: format.count(orders.data?.total ?? 0) })}
              </Button>
            </Section>
          )}
          {drafts.data?.length !== 0 && (
            <Section title={t("draftsTitle")} state={drafts} error={t("draftsError")}>
              <Stack component="ul" spacing={1.5} sx={list}>
                {drafts.data?.map((project) => (
                  <Paper component="li" key={project.id} variant="outlined" sx={{ p: 2 }}>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }} justifyContent="space-between">
                      <Stack sx={{ minWidth: 0 }}>
                        <Typography fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{project.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{editor("remaining", { hours: left(project.expires) })}</Typography>
                      </Stack>
                      <Button component={Link} href={`/editor/?project=${project.id}`} variant="outlined" size="small" sx={{ alignSelf: "flex-start" }}>
                        {t("continue")}
                      </Button>
                    </Stack>
                  </Paper>
                ))}
              </Stack>
            </Section>
          )}
        </>
      )}
    </Stack>
  );
}
