"use client";

import { Alert, Button, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useWishlist } from "@/contexts/WishlistContext";
import { Link } from "@/i18n/routing";
import { restockService, type RestockItem } from "@/services/favoriteService";

/** Combinations the shopper is waiting for, each with a cancel button (F-326). */
export default function AccountRestockList() {
  const t = useTranslations("common.marketplaceNotifications");
  const locale = useLocale();
  const { revision, toggleRestock } = useWishlist();
  const [items, setItems] = useState<RestockItem[]>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setFailed(false);
    const abort = new AbortController();
    restockService.list(locale, abort.signal)
      .then(({ data }) => { if (!abort.signal.aborted) setItems(data); })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [locale, revision, retry]);

  if (failed) return <Alert severity="error" action={<Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>{t("error")}</Alert>;
  if (!items) return <Typography role="status">{t("loading")}</Typography>;
  if (!items.length) return <Typography color="text.secondary">{t("waitingEmpty")}</Typography>;
  return (
    <Stack spacing={1.5}>
      {items.map((item) => (
        <Paper key={item.variant_id} variant="outlined" sx={{ p: 2 }}>
          <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between" flexWrap="wrap">
            <Stack sx={{ minWidth: 0, overflowWrap: "anywhere" }}>
              {item.path ? <Link href={item.path}>{item.name}</Link> : <Typography>{item.name}</Typography>}
              <Typography variant="body2" color="text.secondary">
                {[item.color, item.size, item.model].filter(Boolean).join(" · ")}
              </Typography>
            </Stack>
            <Button variant="outlined" aria-label={t("cancelFor", { name: item.name })}
              onClick={() => toggleRestock(item.variant_id, item.product_id)}>{t("cancel")}</Button>
          </Stack>
        </Paper>
      ))}
    </Stack>
  );
}
