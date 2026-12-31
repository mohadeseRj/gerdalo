"use client";

import { useState, useTransition } from "react";
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, Select, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import styles from "./Directory.module.css";
import TuneIcon from "@mui/icons-material/Tune";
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
  const chips = (selected: string[], change: (next: string[]) => void) =>
    <Stack direction="row" flexWrap="wrap" gap={1} role="group" aria-label={t("fields")}>
      <Chip label={t("all")} aria-pressed={!selected.length} onClick={() => change([])} className={styles.pill} />
      {options.map(key => <Chip key={key} label={fields(key)} aria-pressed={selected.includes(key)}
        className={styles.pill} onClick={() => change(toggle(selected, key))} />)}
    </Stack>;

  return (
    <Box className={styles.controls} aria-busy={pending}>
      <Stack direction="row" alignItems="center" gap={2}>
        <Typography component="h2" fontWeight={900} fontSize={{ xs: 20, md: 26 }}>{t("heading")}</Typography>
        {total !== undefined && <Typography className={styles.count} role="status" aria-live="polite">
          {t("count", { count: total })}
        </Typography>}
      </Stack>
      <Box className={styles.fields}>
        {chips(query.specialty, specialty => replace({ specialty, q: "" }))}
      </Box>
      {options.length > 0 && <Box sx={{ display: { xs: "block", md: "none" } }}>
        <Button variant="outlined" startIcon={<TuneIcon />} onClick={() => setChosen(query.specialty)}>
          {t("filters", { count: query.specialty.length })}
        </Button>
      </Box>}
      <Select id="designer-directory-sort" value={query.sort} size="small" className={styles.sort}
        inputProps={{ "aria-label": t("sort") }} onChange={event => replace({ sort: event.target.value as DirectorySort })}>
        {directorySorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
      </Select>
      {options.length > 0 && (
        <Dialog fullScreen open={!!chosen} onClose={() => setChosen(undefined)}>
          <DialogTitle component="div">
            <Stack direction="row" alignItems="center" justifyContent="space-between">
              {t("fields")}
              <Button onClick={() => setChosen([])}>{t("removeAll")}</Button>
              <IconButton aria-label={t("close")} onClick={() => setChosen(undefined)}><CloseIcon /></IconButton>
            </Stack>
          </DialogTitle>
          <DialogContent dividers>{chips(chosen ?? [], setChosen)}</DialogContent>
          <DialogActions sx={{ p: 2 }}>
            <Button fullWidth variant="contained" onClick={() => {
              replace({ specialty: chosen ?? [], q: "" });
              setChosen(undefined);
            }}>{t("apply")}</Button>
          </DialogActions>
        </Dialog>
      )}
      {/* The old cards stay while the new ones load, so say that a change is on its way. */}
      {pending && <Typography role="status" sx={{ width: "100%" }}>{t("loading")}</Typography>}
    </Box>
  );
}
