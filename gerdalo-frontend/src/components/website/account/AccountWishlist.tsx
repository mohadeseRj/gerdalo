"use client";

import { Alert, Box, Button, IconButton, Pagination, Paper, Snackbar, Stack, Typography } from "@mui/material";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import ProductCard from "@/components/website/products/ProductCard";
import RestockButton from "@/components/website/products/RestockButton";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { favoriteService, favoriteTypes, type FavoriteItem, type FavoritePage, type FavoriteType } from "@/services/favoriteService";

export default function AccountWishlist() {
  const t = useTranslations("common.accountWishlist");
  const locale = useLocale();
  const { user, loading } = useAuth();
  const { revision, toggle, isFavorite } = useWishlist();
  const userId = user?.id;
  const [type, setType] = useState<FavoriteType | "all">("all");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<FavoritePage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [removed, setRemoved] = useState<FavoriteItem>();

  // A removed item leaves the list after the server confirms; other changes refresh in place.
  useEffect(() => { setItems(undefined); }, [userId, locale, page, type]);
  useEffect(() => {
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    favoriteService.list(locale, type, page, abort.signal).then((result) => {
      if (abort.signal.aborted) return;
      if (page > result.last_page) setPage(result.last_page);
      else setItems(result);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, locale, type, page, revision, retry]);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        <Stack direction="row" flexWrap="wrap" gap={1} role="group" aria-label={t("filter")}>
          {(["all", ...favoriteTypes] as const).map((key) => (
            <Button key={key} variant={type === key ? "contained" : "text"} aria-pressed={type === key}
              onClick={() => { setPage(1); setType(key); }}>{t("types." + key)}</Button>
          ))}
        </Stack>
        {failed || (!loading && !userId) ? (
          <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
            {t("loadError")}
          </Alert>
        ) : !items ? <Typography role="status">{t("loading")}</Typography> : items.data.length ? (
          <>
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: {
              xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))",
            } }}>
              {items.data.map((item) => item.product ? (
                <Stack key={item.type + item.id} gap={1} sx={{ minWidth: 0 }}>
                  <Box sx={{ flex: 1 }}>
                    <ProductCard product={item.product} onFavorite={(removing) => { if (removing) setRemoved(item); }} />
                  </Box>
                  {item.type !== "design" && item.product.is_purchasable === false && !item.product.price_incomplete && item.product.variant_id && (
                    <RestockButton variantId={item.product.variant_id} productId={item.type === "ready" ? item.id : null} size="small" />
                  )}
                </Stack>
              ) : (
                <Paper key={item.type + item.id} component="article" variant="outlined" sx={{ p: 2, opacity: 0.55, display: "flex", flexDirection: "column", gap: 1 }}>
                  <Typography component="h2" fontWeight={700} sx={{ overflowWrap: "anywhere" }}>{item.name || t("types." + item.type)}</Typography>
                  <Typography variant="body2">{t("gone")}</Typography>
                  <IconButton aria-label={t("removeProduct", { name: item.name })} onClick={() => toggle(item.type, item.id)}
                    sx={{ alignSelf: "flex-end", mt: "auto" }}>
                    <DeleteOutlineIcon />
                  </IconButton>
                </Paper>
              ))}
            </Box>
            {items.last_page > 1 && <Pagination count={items.last_page} page={items.current_page}
              onChange={(_, selected) => setPage(selected)} />}
          </>
        ) : (
          <Stack spacing={1.5} alignItems="flex-start">
            <Typography color="text.secondary">{t("empty")}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              <Button component={Link} href={PageUrls.Website.Products} variant="outlined">{t("browse")}</Button>
              <Button component={Link} href="/products?type=design" variant="outlined">{t("browseDesigns")}</Button>
            </Stack>
          </Stack>
        )}
      </Stack>
      <Snackbar open={!!removed} autoHideDuration={6000} message={removed && t("removed", { name: removed.name })}
        onClose={(_, reason) => { if (reason !== "clickaway") setRemoved(undefined); }}
        action={<Button color="inherit" sx={{ color: "inherit" }} onClick={() => {
          if (removed && !isFavorite(removed.type, removed.id)) toggle(removed.type, removed.id);
          setRemoved(undefined);
        }}>{t("undo")}</Button>} />
    </Paper>
  );
}
