"use client";

import { Alert, Box, Button, Pagination, Paper, Stack, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import ProductCard from "@/components/website/products/ProductCard";
import { useAuth } from "@/contexts/AuthContext";
import { useWishlist } from "@/contexts/WishlistContext";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import type { ProductPage } from "@/services/productService";
import { wishlistService } from "@/services/wishlistService";

export default function AccountWishlist() {
  const t = useTranslations("common.accountWishlist");
  const locale = useLocale();
  const { user, loading } = useAuth();
  const { revision } = useWishlist();
  const userId = user?.id;
  const [page, setPage] = useState(1);
  const [products, setProducts] = useState<ProductPage>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    setProducts(undefined);
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    wishlistService.list(locale, page, abort.signal).then((result) => {
      if (abort.signal.aborted) return;
      if (page > result.last_page) setPage(result.last_page);
      else setProducts(result);
    }).catch(() => {
      if (!abort.signal.aborted) setFailed(true);
    });
    return () => abort.abort();
  }, [loading, userId, locale, page, revision, retry]);

  return (
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={2.5}>
        <Typography component="h1" variant="h5" fontWeight={800}>{t("title")}</Typography>
        {failed || (!loading && !userId) ? (
          <Alert severity="error" action={userId && <Button onClick={() => setRetry((count) => count + 1)}>{t("retry")}</Button>}>
            {t("loadError")}
          </Alert>
        ) : !products ? <Typography role="status">{t("loading")}</Typography> : products.data.length ? (
          <>
            <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: {
              xs: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))", xl: "repeat(4, minmax(0, 1fr))",
            } }}>
              {products.data.map((product) => <ProductCard key={product.id} product={product} />)}
            </Box>
            {products.last_page > 1 && <Pagination count={products.last_page} page={products.current_page}
              onChange={(_, selected) => { setProducts(undefined); setPage(selected); }} />}
          </>
        ) : (
          <Stack spacing={1.5} alignItems="flex-start">
            <Typography color="text.secondary">{t("empty")}</Typography>
            <Button component={Link} href={PageUrls.Website.Products} variant="outlined">{t("browse")}</Button>
          </Stack>
        )}
      </Stack>
    </Paper>
  );
}
