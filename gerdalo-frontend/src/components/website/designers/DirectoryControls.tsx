"use client";

import { useState, useTransition } from "react";
import { Box, Button, Checkbox, FormControlLabel, MenuItem, Select, Stack, Typography } from "@mui/material";
import { FilterDrawer, FilterGroup, FilterPanel } from "../products/FilterPanel";
import filters from "../products/ProductsListing.module.css";
import styles from "./Directory.module.css";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { directoryQueryString, directorySorts, type DirectoryQuery, type DirectorySort } from "@/lib/designer-directory-query";

/** `offered` holds only the fields some listed designer has (F-433). */
export default function DirectoryControls({ query, offered, total }: { query: DirectoryQuery; offered: string[]; total?: number }) {
  const t = useTranslations("common.designerDirectory");
  const fields = useTranslations("common.seller");
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>();
  const [pending, startTransition] = useTransition();
  // A chosen field stays visible so that it can be taken off again.
  const options = [...offered, ...query.specialty.filter(key => !offered.includes(key))];

  const replace = (change: Partial<DirectoryQuery>) => {
    startTransition(() => {
      router.replace(PageUrls.Website.Designers + directoryQueryString({ ...query, ...change, page: 1 }), { scroll: false });
    });
  };

  const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(item => item !== key) : [...list, key];
  const specialties = (selected: string[], change: (next: string[]) => void) =>
    <Box className={filters.filters}>
      <FilterGroup title={t("fields")} active={selected.length > 0} expanded>
        <Stack role="group" aria-label={t("fields")}>
          <FormControlLabel label={t("all")} control={<Checkbox checked={!selected.length} onChange={() => change([])} />} />
          {options.map(key => <FormControlLabel key={key} label={fields(key)}
            control={<Checkbox checked={selected.includes(key)} onChange={() => change(toggle(selected, key))} />} />)}
        </Stack>
      </FilterGroup>
    </Box>;

  return (
    <>
      {options.length > 0 && <Box className={styles.fields}>
        <FilterPanel inline active={query.specialty.length > 0} onClear={() => replace({ specialty: [], q: "" })}>
          {specialties(query.specialty, specialty => replace({ specialty, q: "" }))}
        </FilterPanel>
      </Box>}
      <Box className={styles.controls} aria-busy={pending}>
        <Stack direction="row" alignItems="center" gap={2}>
          <Typography component="h2" fontWeight={900} fontSize={{ xs: 20, md: 26 }}>{t("heading")}</Typography>
          {total !== undefined && <Typography className={styles.count} role="status" aria-live="polite">
            {t("count", { count: total })}
          </Typography>}
        </Stack>
        {options.length > 0 && <Box sx={{ display: { xs: "block", md: "none" } }}>
          <FilterDrawer count={query.specialty.length} open={!!chosen} onOpen={() => setChosen(query.specialty)}
            onClose={() => setChosen(undefined)} onClear={() => setChosen([])}
            action={<Button fullWidth variant="contained" onClick={() => {
              replace({ specialty: chosen ?? [], q: "" });
              setChosen(undefined);
            }}>{t("apply")}</Button>}>
            {specialties(chosen ?? [], setChosen)}
          </FilterDrawer>
        </Box>}
        <Select id="designer-directory-sort" value={query.sort} size="small" className={styles.sort}
          inputProps={{ "aria-label": t("sort") }} onChange={event => replace({ sort: event.target.value as DirectorySort })}>
          {directorySorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
        </Select>
        {/* The old cards stay while the new ones load, so say that a change is on its way. */}
        {pending && <Typography role="status" sx={{ width: "100%" }}>{t("loading")}</Typography>}
      </Box>
    </>
  );
}
