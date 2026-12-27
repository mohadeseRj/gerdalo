"use client";

import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import { Accordion, AccordionDetails, AccordionSummary, Alert, Badge, Button, Pagination, Paper, Stack, Typography } from "@mui/material";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceNotifications } from "@/contexts/MarketplaceNotificationsContext";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { marketplaceNotificationService, type MarketplaceNotice, type MarketplaceNoticePage } from "@/services/marketplaceNotificationService";

export default function AccountNotifications() {
  const t = useTranslations("common.marketplaceNotifications");
  const locale = useLocale();
  const format = useFormatter();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const { refreshUnread } = useMarketplaceNotifications();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<MarketplaceNoticePage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState<string>();
  const [readFailed, setReadFailed] = useState<string>();

  useEffect(() => {
    setResult(undefined);
    setFailed(false);
    setExpanded(undefined);
    setReadFailed(undefined);
    if (loading || !userId) return;
    const abort = new AbortController();
    marketplaceNotificationService.list(locale, page, abort.signal).then((notices) => {
      if (!abort.signal.aborted) setResult(notices);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, locale, page, retry]);

  async function markRead(notice: MarketplaceNotice) {
    if (notice.read_at) return;
    setReadFailed(undefined);
    try {
      const { data } = await marketplaceNotificationService.read(locale, notice.id);
      setResult((current) => current && {
        ...current,
        data: current.data.map((item) => item.id === notice.id ? { ...item, read_at: data.read_at } : item),
      });
      refreshUnread();
    } catch {
      setReadFailed(notice.id);
    }
  }

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        {failed || (!loading && !userId) ? (
          <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
            {t("error")}
          </Alert>
        ) : !result ? <Typography role="status">{t("loading")}</Typography> : result.data.length ? (
          <>
            <Stack spacing={1.5}>
              {result.data.map((notice) => (
                <Accordion key={notice.id} disableGutters variant="outlined" expanded={expanded === notice.id}
                  onChange={(_, open) => {
                    setExpanded(open ? notice.id : undefined);
                    if (open) void markRead(notice);
                  }} sx={{ "&::before": { display: "none" } }}>
                  <AccordionSummary id={`notice-${notice.id}`} aria-controls={`notice-body-${notice.id}`}
                    expandIcon={<ExpandMoreIcon />}>
                    <Stack direction={{ xs: "column", sm: "row" }} gap={1} alignItems={{ xs: "start", sm: "center" }}
                      justifyContent="space-between" sx={{ width: "100%", minWidth: 0, me: 1 }}>
                      <Stack direction="row" gap={1.5} alignItems="center" sx={{ minWidth: 0 }}>
                        {!notice.read_at && <Badge variant="dot" color="error" aria-label={t("unread")} sx={{ mx: 0.75 }} />}
                        <Typography fontWeight={notice.read_at ? 500 : 800}>{t(`kinds.${notice.kind}`)}</Typography>
                      </Stack>
                      <Typography variant="caption" component="time" dateTime={notice.created_at} color="text.secondary">
                        {format.dateTime(new Date(notice.created_at), { dateStyle: "medium", timeZone: "Asia/Tehran" })}
                      </Typography>
                    </Stack>
                  </AccordionSummary>
                  <AccordionDetails>
                    <Stack spacing={1.5} alignItems="flex-start">
                      {readFailed === notice.id && <Alert severity="error"
                        action={<Button onClick={() => void markRead(notice)}>{t("retry")}</Button>}>{t("readError")}</Alert>}
                      <Typography sx={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", width: "100%" }}>
                        {notice.message ?? t("approvedMessage")}
                      </Typography>
                      {notice.kind !== "announcement" && <Button component={Link} href={PageUrls.Website.AccountProfile}>{t("viewProfile")}</Button>}
                    </Stack>
                  </AccordionDetails>
                </Accordion>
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
