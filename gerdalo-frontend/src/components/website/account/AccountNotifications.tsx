"use client";

import { useRouter } from "@/lib/router";
import { Alert, Badge, Button, Pagination, Paper, Stack, Typography } from "@mui/material";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceNotifications } from "@/contexts/MarketplaceNotificationsContext";
import { studioPath } from "@/lib/studio-path";
import AccountRestockList from "@/components/website/account/AccountRestockList";

import { marketplaceNotificationService, type MarketplaceNotice, type MarketplaceNoticePage } from "@/services/marketplaceNotificationService";

export default function AccountNotifications() {
  const t = useTranslations("common.marketplaceNotifications");
  const locale = useLocale();
  const format = useFormatter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const router = useRouter();
  const [filter, setFilter] = useState("all");
  const { unreadCount, refreshUnread } = useMarketplaceNotifications();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<MarketplaceNoticePage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [readFailed, setReadFailed] = useState<string>();

  useEffect(() => {
    setResult(undefined);
    setFailed(false);

    setReadFailed(undefined);
    if (loading || !userId || filter === "restock") return;
    const abort = new AbortController();
    marketplaceNotificationService.list(locale, page, abort.signal, filter).then((notices) => {
      if (!abort.signal.aborted) setResult(notices);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, locale, page, retry, filter]);

  async function markRead(notice: MarketplaceNotice) {
    if (notice.read_at) {
      if (notice.path) router.push(studioPath(notice.path));
      return;
    }
    setReadFailed(undefined);
    try {
      const { data } = await marketplaceNotificationService.read(locale, notice.id);
      setResult((current) => current && {
        ...current,
        data: current.data.map((item) => item.id === notice.id ? { ...item, read_at: data.read_at } : item),
      });
      refreshUnread();
      if (notice.path) router.push(studioPath(notice.path));
    } catch {
      setReadFailed(notice.id);
    }
  }

  async function readAll() {
    setBusy(true);
    try {
      await marketplaceNotificationService.readAll(locale);
      refreshUnread();
      setRetry(value => value + 1);
    } catch {
      setReadFailed("all");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <Stack direction="row" flexWrap="wrap" gap={1}>
          {["all", "studio", "restock"].map(key => (
            <Button key={key} variant={filter === key ? "contained" : "text"} aria-pressed={filter === key}
              onClick={() => { setPage(1); setFilter(key); }}>{t(key)}</Button>
          ))}
          {filter !== "restock" && <Button loading={busy} disabled={!unreadCount && !result?.data.some(item => !item.read_at)} onClick={readAll}>{t("readAll")}</Button>}
        </Stack>
        {readFailed && <Alert severity="error">{t("readError")}</Alert>}
        {filter === "restock" && userId ? <AccountRestockList /> : failed || (!loading && !userId) ? (
          <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
            {t("error")}
          </Alert>
        ) : !result ? <Typography role="status">{t("loading")}</Typography> : result.data.length ? (
          <>
            <Stack spacing={1.5}>
              {result.data.map((notice) => (
                <Paper key={notice.id} variant="outlined" component="button" type="button"
                  onClick={() => void markRead(notice)}
                  sx={{ p: 2, textAlign: "start", cursor: "pointer", fontFamily: "inherit", width: "100%" }}>
                  <Stack spacing={1}>
                    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" justifyContent="space-between">
                      <Typography fontWeight={notice.read_at ? 500 : 800}>
                        {!notice.read_at && <Badge variant="dot" color="error" aria-label={t("unread")} sx={{ mx: 1 }} />}
                        {notice.title ?? t("kinds." + notice.kind)}
                      </Typography>
                      <Typography variant="caption" component="time" dateTime={notice.created_at} color="text.secondary">
                        {format.dateTime(new Date(notice.created_at), { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Tehran" })}
                      </Typography>
                    </Stack>
                    <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", fontWeight: notice.read_at ? 400 : 700 }}>
                      {notice.message ?? t("approvedMessage")}
                    </Typography>
                  </Stack>
                </Paper>
              ))}
            </Stack>
            {result.last_page > 1 && <Pagination count={result.last_page} page={result.current_page}
              onChange={(_, selected) => { setResult(undefined); setPage(selected); }} />}
          </>
        ) : <Typography color="text.secondary">{t("empty")}</Typography>}
      </Stack>
    </Paper>
  );
}
