'use client';

import { useEffect, useId, useState } from 'react';
import { Alert, Button, LinearProgress, Pagination, Stack, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import type { Paged } from '@/services/designerWorkflowService';

export default function TaxonomyLookup<T extends { id: number }>({
  label, load, name, onSelect, disabled, exclude = [],
}: {
  label: string;
  load: (query: URLSearchParams, signal: AbortSignal) => Promise<Paged<T>>;
  name: (value: T) => string;
  onSelect: (value: T) => void;
  disabled?: boolean;
  exclude?: number[];
}) {
  const t = useTranslations('taxonomyPanel');
  const id = useId();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<Paged<T>>();
  const [failed, setFailed] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (disabled) return;
    const abort = new AbortController();
    setResult(undefined);
    setFailed(false);
    const timer = setTimeout(() => {
      load(new URLSearchParams({ q: query, page: String(page) }), abort.signal)
        .then(data => { if (!abort.signal.aborted) setResult(data); })
        .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    }, 250);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [disabled, load, page, query, revision]);

  const rows = result?.data.filter(row => !exclude.includes(row.id));
  return <Stack spacing={1} aria-busy={!disabled && !result && !failed}>
    <TextField id={id} size="small" label={label} value={query} disabled={disabled}
      onChange={event => { setQuery(event.target.value); setPage(1); }} />
    {!disabled && !result && !failed && <LinearProgress aria-label={t('loading')} />}
    {!disabled && failed && <Alert severity="error" action={<Button onClick={() => setRevision(value => value + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>}
    {!disabled && rows && (rows.length === 0 ? <Typography>{t('empty')}</Typography> : <Stack direction="row" gap={1} flexWrap="wrap">
      {rows.map(row => <Button key={row.id} variant="outlined" size="small" onClick={() => onSelect(row)}>{name(row)}</Button>)}
    </Stack>)}
    {!disabled && result && result.last_page > 1 && <Pagination page={page} count={result.last_page} onChange={(_, value) => setPage(value)} />}
  </Stack>;
}
