"use client";

import { useEffect, useState } from "react";
import { Alert, Autocomplete, Button, IconButton, Stack, TextField, Typography } from "@mui/material";
import ArrowUpwardIcon from "@mui/icons-material/ArrowUpward";
import ArrowDownwardIcon from "@mui/icons-material/ArrowDownward";
import CloseIcon from "@mui/icons-material/Close";
import { useTranslations } from "next-intl";
import { blogAdminService } from "@/services/blogAdminService";
import { moveBlogProduct } from "@/lib/blog-admin-form";

type Option = { id: number; name: string };

export default function BlogProductPicker({ locale, ids, onChange }: {
  locale: string;
  ids: number[];
  onChange: (ids: number[]) => void;
}) {
  const t = useTranslations("common.dashboard.blog.posts");
  const [query, setQuery] = useState("");
  const [options, setOptions] = useState<Option[]>([]);
  const [labels, setLabels] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const params = new URLSearchParams();
    ids.forEach(id => params.append("ids[]", String(id)));
    if (ids.length) {
      blogAdminService.productOptions(locale, params, request.signal).then(({ data }) => {
        setLabels(previous => ({ ...previous, ...Object.fromEntries(data.map(option => [option.id, option.name])) }));
      }).catch(() => undefined);
    }
    return () => request.abort();
  }, [ids, locale]);

  useEffect(() => {
    const request = new AbortController();
    setLoading(true);
    setError(false);
    const timer = setTimeout(() => {
      blogAdminService.productOptions(locale, new URLSearchParams({ q: query.trim() }), request.signal)
        .then(({ data }) => setOptions(data))
        .catch(() => {
          if (!request.signal.aborted) {
            setOptions([]);
            setError(true);
          }
        })
        .finally(() => {
          if (!request.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      request.abort();
    };
  }, [locale, query, attempt]);

  return (
    <Stack spacing={1}>
      <Autocomplete
        size="small"
        value={null}
        inputValue={query}
        onInputChange={(_, value) => setQuery(value)}
        onChange={(_, option) => {
          if (!option || ids.includes(option.id)) return;
          setLabels(previous => ({ ...previous, [option.id]: option.name }));
          onChange([...ids, option.id]);
        }}
        options={options.filter(option => !ids.includes(option.id))}
        getOptionLabel={option => option.name}
        filterOptions={items => items}
        getOptionKey={option => option.id}
        loading={loading}
        loadingText={t("productLoading")}
        noOptionsText={t("productEmpty")}
        disabled={ids.length >= 50}
        renderInput={params => <TextField {...params} label={t("productSearch")} />}
      />
      {error && <Alert severity="error" action={<Button onClick={() => setAttempt(n => n + 1)}>{t("productRetry")}</Button>}>{t("productLoadError")}</Alert>}
      <Stack component="ol" spacing={0.5} sx={{ my: 0, ps: 3 }}>
        {ids.map((id, index) => (
          <li key={id}>
            <Stack direction="row" alignItems="center">
              <Typography variant="body2" sx={{ flex: 1 }}><bdi>{labels[id] || id}</bdi></Typography>
              <IconButton size="small" aria-label={t("productMoveUp")} disabled={index === 0} onClick={() => onChange(moveBlogProduct(ids, index, -1))}><ArrowUpwardIcon fontSize="small" /></IconButton>
              <IconButton size="small" aria-label={t("productMoveDown")} disabled={index === ids.length - 1} onClick={() => onChange(moveBlogProduct(ids, index, 1))}><ArrowDownwardIcon fontSize="small" /></IconButton>
              <IconButton size="small" aria-label={t("productRemove")} onClick={() => onChange(ids.filter(selected => selected !== id))}><CloseIcon fontSize="small" /></IconButton>
            </Stack>
          </li>
        ))}
      </Stack>
    </Stack>
  );
}
