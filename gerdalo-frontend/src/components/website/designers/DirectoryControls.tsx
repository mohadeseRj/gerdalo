"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { MenuItem, Stack, TextField } from "@mui/material";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { directoryQueryString, directorySearchLimit, directorySorts, type DirectoryQuery, type DirectorySort } from "@/lib/designer-directory-query";

export default function DirectoryControls({ query }: { query: DirectoryQuery }) {
  const t = useTranslations("common.designerDirectory");
  const router = useRouter();
  const [draft, setDraft] = useState(query.q);
  const [pending, startTransition] = useTransition();
  const submitted = useRef<string | null>(null);
  const searchTimer = useRef<number | undefined>(undefined);
  const term = draft.trim();

  useEffect(() => {
    if (submitted.current === query.q) {
      submitted.current = null;
    } else {
      setDraft(query.q);
    }
  }, [query.q]);

  const replace = useCallback((q: string, sort: DirectorySort) => {
    window.clearTimeout(searchTimer.current);
    if (q !== query.q) submitted.current = q;
    startTransition(() => {
      router.replace(PageUrls.Website.Designers + directoryQueryString({ q, sort, page: 1 }), { scroll: false });
    });
  }, [query.q, router]);

  useEffect(() => {
    if (term === query.q) return;
    searchTimer.current = window.setTimeout(() => replace(term, query.sort), 350);
    return () => window.clearTimeout(searchTimer.current);
  }, [term, query.q, query.sort, replace]);

  return (
    <Stack component="form" direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mb: 3 }}
      aria-busy={pending} role="search" onSubmit={event => {
        event.preventDefault();
        if (term !== query.q) replace(term, query.sort);
      }}>
      <TextField id="designer-directory-search" label={t("search")} type="search" name="q" value={draft}
        fullWidth slotProps={{ htmlInput: { maxLength: directorySearchLimit } }}
        onChange={event => setDraft(event.target.value)} />
      <TextField id="designer-directory-sort" select label={t("sort")} value={query.sort} name="sort"
        sx={{ minWidth: { sm: 220 } }} onChange={event => replace(term, event.target.value as DirectorySort)}>
        {directorySorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
      </TextField>
    </Stack>
  );
}
