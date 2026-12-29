"use client";

import { useState, useTransition } from "react";
import { Alert, Box, Button, MenuItem, Paper, Skeleton, Stack, TextField, Typography } from "@mui/material";
import { useLocale, useTranslations } from "next-intl";
import ProductCard from "@/components/website/products/ProductCard";
import { productGrid } from "@/components/website/products/product-grid";
import { useRouter } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { designerQueryString, workSorts, type DesignerQuery } from "@/lib/designer-directory-query";
import { getDesignerWorks, type DesignerWorks as Works } from "@/services/designerDirectoryService";
import Pager from "./Pager";

/** One tab of works. `initial` is null when its request failed, and only this tab is asked again (F-442). */
export default function DesignerWorks({ slug, tab, query, initial }: {
  slug: string; tab: "products" | "designs"; query: DesignerQuery; initial: Works | null;
}) {
  const t = useTranslations("common.publicDesigner");
  const locale = useLocale();
  const router = useRouter();
  const [works, setWorks] = useState(initial);
  const [retrying, setRetrying] = useState(false);
  const [pending, startTransition] = useTransition();
  const base = PageUrls.Website.Designers + encodeURIComponent(slug) + "/";
  const href = (change: Partial<DesignerQuery>) => base + designerQueryString({ ...query, ...change });
  const change = (next: Partial<DesignerQuery>) => startTransition(() => router.push(href({ ...next, page: 1 }), { scroll: false }));

  async function retry() {
    setRetrying(true);
    setWorks(await getDesignerWorks(locale, slug, tab, query).catch(() => null));
    setRetrying(false);
  }

  if (retrying) return <Box sx={productGrid} aria-busy="true">
    {[0, 1, 2, 3].map(key => <Skeleton key={key} variant="rounded" sx={{ height: 250 }} />)}
  </Box>;
  if (!works) return <Alert severity="error" action={<Button onClick={retry}>{t("retry")}</Button>}>{t("tabError")}</Alert>;

  return (
    <Stack spacing={2} aria-busy={pending}>
      <Stack direction={{ xs: "column", sm: "row" }} gap={1.5} justifyContent="flex-end">
        {works.categories.length > 1 && <TextField select size="small" id="designer-category" label={t("category")}
          value={works.categories.some(option => option.value === query.category) ? query.category : ""}
          onChange={event => change({ category: event.target.value })} sx={{ minWidth: 200 }}>
          <MenuItem value="">{t("allCategories")}</MenuItem>
          {works.categories.map(option => <MenuItem key={option.value} value={option.value}>{option.label}</MenuItem>)}
        </TextField>}
        <TextField select size="small" id="designer-sort" label={t("sort")} value={query.sort} sx={{ minWidth: 200 }}
          onChange={event => change({ sort: event.target.value as DesignerQuery["sort"] })}>
          {workSorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
        </TextField>
      </Stack>
      {works.data.length > 0
        ? <Box sx={productGrid} data-testid="designer-works">
          {works.data.map(product => <ProductCard key={product.id} product={product} />)}
        </Box>
        : <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: "var(--radius-lg)", bgcolor: "var(--paper-0)", color: "var(--ink-900)" }}>
          <Typography>{t("emptyFiltered")}</Typography>
        </Paper>}
      <Pager page={works.current_page} pages={works.last_page} label={t("pagination")} href={page => href({ page })} />
    </Stack>
  );
}
