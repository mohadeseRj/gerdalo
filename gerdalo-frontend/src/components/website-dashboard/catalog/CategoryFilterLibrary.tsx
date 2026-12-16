'use client';

import { Alert, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { catalogAttributesService, filterLabel, type AttributeFilter, type FilterLibrary } from '@/services/catalogAttributesService';
import FilterDefinitionDialog from './FilterDefinitionDialog';

export default function CategoryFilterLibrary() {
  const t = useTranslations('common.catalogAttributes');
  const locale = useLocale();
  const [library, setLibrary] = useState<FilterLibrary>();
  const [editing, setEditing] = useState<AttributeFilter | null>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    catalogAttributesService.library(controller.signal).then(result => {
      if (!controller.signal.aborted) setLibrary(result);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [retry]);

  if (error) return <Alert severity="error" action={<Button onClick={() => { setError(false); setRetry(value => value + 1); }}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
  if (!library) return <LinearProgress aria-label={t('loading')} />;
  if (library.version === null) return <Alert severity="info">{t('inactive')}</Alert>;
  const version = library.version;

  return <Stack spacing={2}>
    <Button sx={{ alignSelf: 'start' }} variant="contained" onClick={() => setEditing(null)}>{t('create')}</Button>
    {library.filters.map(filter => <Paper key={filter.id} variant="outlined" sx={{ p: 2 }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1}>
        <Typography>{filterLabel(filter.labels, locale)}</Typography>
        <Button onClick={() => setEditing(filter)}>{t('edit')}</Button>
      </Stack>
    </Paper>)}
    {editing !== undefined && <FilterDefinitionDialog initial={editing ?? undefined} onClose={() => setEditing(undefined)}
      onSave={async definition => {
        setLibrary(await catalogAttributesService.save(version, definition, editing?.id));
        setEditing(undefined);
      }} />}
  </Stack>;
}
