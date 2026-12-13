import { Alert, Box, Paper, Skeleton, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ApiError } from "@/lib/api-client";
import type { DirectoryQuery } from "@/lib/designer-directory-query";
import { getDesignerDirectory } from "@/services/designerDirectoryService";
import { productGrid } from "@/components/website/products/product-grid";
import DirectoryCard from "./DirectoryCard";
import DirectoryPagination from "./DirectoryPagination";
import DirectoryRetry from "./DirectoryRetry";

const grid = {
  ...productGrid,
  gridTemplateColumns: { ...productGrid.gridTemplateColumns, xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))" },
};

export function DirectoryLoading({ label }: { label: string }) {
  return <>
    <Typography role="status">{label}</Typography>
    <Box sx={grid} aria-hidden="true">
      {Array.from({ length: 4 }, (_, index) => <Skeleton key={index} variant="rounded" sx={{ height: 250 }} />)}
    </Box>
  </>;
}

export default async function DirectoryResults({ locale, query }: { locale: string; query: DirectoryQuery }) {
  const t = await getTranslations("common.designerDirectory");
  const page = await getDesignerDirectory(locale, query).catch((error: unknown) => {
    if (error instanceof ApiError && error.status === 404) notFound();
    return null;
  });
  if (!page) return <Alert severity="error" action={<DirectoryRetry label={t("retry")} />}>{t("error")}</Alert>;

  return <>
    <Typography role="status" aria-live="polite" aria-atomic="true" fontWeight={700} sx={{ mb: 2.5 }}>
      {t("count", { count: page.total })}
    </Typography>
    {page.data.length === 0 ? (
      <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: "var(--radius-lg)" }}>
        <Typography>{t(query.q || query.page > 1 ? "noResults" : "empty")}</Typography>
      </Paper>
    ) : (
      <Box sx={{ ...grid, listStyle: "none", p: 0, m: 0 }} component="ul" data-testid="designer-directory-grid">
        {page.data.map(card => <DirectoryCard key={card.slug} card={card} />)}
      </Box>
    )}
    {page.last_page > 1 && <DirectoryPagination query={query} pages={page.last_page} />}
  </>;
}
