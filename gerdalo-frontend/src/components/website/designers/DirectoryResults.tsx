import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import { directoryQueryString, type DirectoryQuery } from "@/lib/designer-directory-query";
import { loadDirectory } from "./load-directory";
import { productGrid } from "@/components/website/products/product-grid";
import DirectoryCard from "./DirectoryCard";
import DirectoryControls from "./DirectoryControls";
import DirectoryPagination from "./DirectoryPagination";
import DirectoryRetry from "./DirectoryRetry";
import ClearFilters from "./ClearFilters";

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
  const page = await loadDirectory(locale, directoryQueryString(query));
  const filtered = query.q !== "" || query.specialty.length > 0 || query.page > 1;

  return <>
    {!page ? <Alert severity="error" action={<DirectoryRetry label={t("retry")} />}>{t("error")}</Alert> : <>
      {page.data.length === 0 ? (
        <Paper variant="outlined" sx={{ p: 5, textAlign: "center", borderRadius: "var(--radius-lg)", bgcolor: "var(--paper-0)", color: "var(--ink-900)" }}>
          <Stack alignItems="center" gap={2}>
            <Typography>{t(filtered ? "noResults" : "empty")}</Typography>
            {filtered && <ClearFilters href={directoryQueryString({ q: "", specialty: [], sort: query.sort, page: 1 })} label={t("clearFilters")} />}
          </Stack>
        </Paper>
      ) : (
        <Box sx={{ ...grid, listStyle: "none", p: 0, m: 0 }} component="ul" data-testid="designer-directory-grid">
          {page.data.map(card => <DirectoryCard key={card.slug} card={card} />)}
        </Box>
      )}
      <DirectoryPagination query={query} pages={page.last_page} />
    </>}
  </>;
}

/** Outside the keyed boundary of the results, so typing in the search box keeps its focus. */
export async function DirectoryFilters({ locale, query }: { locale: string; query: DirectoryQuery }) {
  const page = await loadDirectory(locale, directoryQueryString(query));
  return <DirectoryControls query={query} offered={page?.specialties ?? []} />;
}

export async function DirectoryCount({ locale, query }: { locale: string; query: DirectoryQuery }) {
  const t = await getTranslations("common.designerDirectory");
  const page = await loadDirectory(locale, directoryQueryString(query));
  return page && <Typography role="status" aria-live="polite" aria-atomic="true" fontWeight={700} sx={{ mb: 1 }}>
    {t("count", { count: page.total })}
  </Typography>;
}
