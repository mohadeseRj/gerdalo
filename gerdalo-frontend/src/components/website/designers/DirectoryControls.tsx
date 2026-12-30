"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography } from "@mui/material";
import CloseIcon from "@mui/icons-material/Close";
import TuneIcon from "@mui/icons-material/Tune";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { directoryQueryString, directorySearchLimit, directorySorts, type DirectoryQuery, type DirectorySort } from "@/lib/designer-directory-query";

/** `offered` holds only the fields some listed designer has (F-433). */
export default function DirectoryControls({ query, offered }: { query: DirectoryQuery; offered: string[] }) {
  const t = useTranslations("common.designerDirectory");
  const fields = useTranslations("common.seller");
  const router = useRouter();
  const [draft, setDraft] = useState(query.q);
  const [chosen, setChosen] = useState<string[]>();
  const [pending, startTransition] = useTransition();
  const submitted = useRef<string | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  const term = draft.trim();
  // A chosen field stays visible so that it can be taken off again.
  const options = [...offered, ...query.specialty.filter(key => !offered.includes(key))];

  useEffect(() => {
    if (submitted.current === query.q) {
      submitted.current = null;
    } else {
      setDraft(query.q);
    }
  }, [query.q]);

  const replace = useCallback((change: Partial<DirectoryQuery>) => {
    window.clearTimeout(searchTimer.current);
    if (change.q !== undefined && change.q !== query.q) submitted.current = change.q;
    startTransition(() => {
      router.replace(PageUrls.Website.Designers + directoryQueryString({ ...query, ...change, page: 1 }), { scroll: false });
    });
  }, [query, router]);

  useEffect(() => {
    if (term === query.q) return;
    searchTimer.current = window.setTimeout(() => replace({ q: term }), 350);
    return () => window.clearTimeout(searchTimer.current);
  }, [term, query.q, replace]);

  const toggle = (list: string[], key: string) => list.includes(key) ? list.filter(item => item !== key) : [...list, key];
  const chips = (selected: string[], change: (next: string[]) => void) =>
    <Stack direction="row" flexWrap="wrap" gap={1} role="group" aria-label={t("fields")}>
      {options.map(key => {
        const active = selected.includes(key);
        return <Chip key={key} label={fields(key)} aria-pressed={active} variant={active ? "filled" : "outlined"}
          onClick={() => change(toggle(selected, key))}
          sx={{ minHeight: 36, color: "var(--ink-900)", borderColor: "var(--line)", ...(active && { bgcolor: "var(--yellow-500)", color: "common.black", fontWeight: 700,
            "&:hover, &:focus-visible": { bgcolor: "var(--yellow-400)" } }) }} />;
      })}
    </Stack>;

  return (
    <Stack spacing={2} sx={{ mb: 3 }}>
      <Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={2} aria-busy={pending} role="search"
        onSubmit={event => {
          event.preventDefault();
          if (term !== query.q) replace({ q: term });
        }}>
        <TextField id="designer-directory-search" label={t("search")} type="search" name="q" value={draft}
          fullWidth slotProps={{ htmlInput: { maxLength: directorySearchLimit } }}
          onChange={event => setDraft(event.target.value)} />
        <TextField id="designer-directory-sort" select label={t("sort")} value={query.sort} name="sort"
          sx={{ minWidth: { sm: 220 } }} onChange={event => replace({ q: term, sort: event.target.value as DirectorySort })}>
          {directorySorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
        </TextField>
      </Stack>
      {options.length > 0 && <>
        <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1} sx={{ display: { xs: "none", md: "flex" } }}>
          <Typography variant="body2" fontWeight={700}>{t("fields")}:</Typography>
          {chips(query.specialty, specialty => replace({ specialty }))}
        </Stack>
        <Box sx={{ display: { xs: "block", md: "none" } }}>
          <Button variant="outlined" startIcon={<TuneIcon />} onClick={() => setChosen(query.specialty)}>
            {t("filters", { count: query.specialty.length })}
          </Button>
        </Box>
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
              replace({ specialty: chosen ?? [] });
              setChosen(undefined);
            }}>{t("apply")}</Button>
          </DialogActions>
        </Dialog>
      </>}
      {/* The old cards stay while the new ones load, so say that a change is on its way. */}
      {pending && <Typography role="status">{t("loading")}</Typography>}
    </Stack>
  );
}
