import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import { directoryQueryString, type DirectoryQuery } from "@/lib/designer-directory-query";
import { loadDirectory } from "./load-directory";
import styles from "./Directory.module.css";
import DirectoryCard from "./DirectoryCard";
import DirectoryControls from "./DirectoryControls";
import DirectoryPagination from "./DirectoryPagination";
import DirectoryRetry from "./DirectoryRetry";
import ClearFilters from "./ClearFilters";

const grid = {
  display: "grid",
  gap: { xs: 2, lg: 3 },
  gridTemplateColumns: { xs: "minmax(0, 1fr)", sm: "repeat(2, minmax(0, 1fr))", lg: "repeat(3, minmax(0, 1fr))" },
};

export function DirectoryLoading({ label }: { label: string }) {
  return <>
    <Typography role="status">{label}</Typography>
    <Box sx={grid} aria-hidden="true">
      {Array.from({ length: 3 }, (_, index) => <Skeleton key={index} variant="rounded" sx={{ height: 292, borderRadius: "var(--radius-lg)" }} />)}
    </Box>
  </>;
}

export default async function DirectoryResults({ locale, query }: { locale: string; query: DirectoryQuery }) {
  const t = await getTranslations("common.designerDirectory");
  const page = await loadDirectory(locale, directoryQueryString(query));
  const filtered = query.q !== "" || query.specialty.length > 0 || query.page > 1;

  return <div className={styles.results}>
    <DirectoryControls query={query} offered={page?.specialties ?? []} total={page?.total} />
    <div className={styles.cards}>
      {!page ? <Alert severity="error" action={<DirectoryRetry label={t("retry")} />}>{t("error")}</Alert> : <>
        {page.data.length === 0 ? (
          <Paper className={styles.panel} sx={{ p: 5, textAlign: "center" }}>
            <Stack alignItems="center" gap={2}>
              <Typography>{t(filtered ? "noResults" : "empty")}</Typography>
              {filtered && <ClearFilters href={directoryQueryString({ q: "", specialty: [], sort: query.sort, page: 1 })} label={t("clearFilters")} />}
            </Stack>
          </Paper>
        ) : (
          <Box sx={{ ...grid, listStyle: "none", p: 0, m: 0 }} component="ul" data-testid="designer-directory-grid">
            {page.data.map(card => <DirectoryCard key={card.slug} card={card} directory />)}
          </Box>
        )}
        <DirectoryPagination query={query} pages={page.last_page} />
      </>}
    </div>
  </div>;
}

