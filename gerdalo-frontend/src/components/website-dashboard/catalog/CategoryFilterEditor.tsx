'use client';

import { Alert, Autocomplete, Button, IconButton, LinearProgress, Paper, Stack, TextField, Typography } from '@mui/material';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import {
  catalogAttributesService, filterLabel, orderedItem,
  type CategoryFilterEntry, type FilterDraft, type FilterLibrary,
} from '@/services/catalogAttributesService';
import FilterDefinitionDialog from './FilterDefinitionDialog';

export default function CategoryFilterEditor({ categoryId, entries, canCreate, disabled, onChange }: {
  categoryId: number;
  entries?: CategoryFilterEntry[];
  canCreate: boolean;
  disabled: boolean;
  onChange: (entries: CategoryFilterEntry[]) => void;
}) {
  const t = useTranslations('common.catalogAttributes');
  const locale = useLocale();
  const [library, setLibrary] = useState<FilterLibrary>();
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState(false);
  const [creating, setCreating] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    catalogAttributesService.library(controller.signal, categoryId).then(result => {
      if (!controller.signal.aborted) setLibrary(result);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [categoryId, retry]);

  if (error) return <Alert severity="error" action={<Button onClick={() => { setError(false); setRetry(value => value + 1); }}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
  if (!library) return <LinearProgress aria-label={t('loading')} />;
  if (!library.available) return <Alert severity="info">{t('inactive')}</Alert>;
  const selected: CategoryFilterEntry[] = entries ?? library.filter_ids.map(id => ({ id }));
  const available = library.filters.filter(filter => !selected.some(entry => 'id' in entry && entry.id === filter.id));

  return <Stack spacing={2} sx={{ py: 2 }}>
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }}>
      <Autocomplete sx={{ flex: 1 }} value={null} disabled={disabled || selected.length >= 100} options={available}
        getOptionLabel={filter => filterLabel(filter.labels, locale)} noOptionsText={t('noAvailable')}
        onChange={(_, filter) => { if (filter) onChange([...selected, { id: filter.id }]); }}
        renderInput={params => <TextField {...params} label={t('chooseLibrary')} />} />
      {canCreate && <Button variant="outlined" disabled={disabled || selected.length >= 100} onClick={() => setCreating(true)}>{t('create')}</Button>}
    </Stack>
    {!selected.length && <Typography color="text.secondary">{t('emptyCategory')}</Typography>}
    {selected.map((entry, index) => {
      const filter = 'id' in entry ? library.filters.find(item => item.id === entry.id) : entry.definition;
      const label = filter ? filterLabel(filter.labels, locale) : '';
      return <Paper variant="outlined" key={'id' in entry ? entry.id : `draft-${index}`} sx={{ p: 1 }}>
        <Stack direction="row" alignItems="center" gap={1}>
          <Typography sx={{ flex: 1, overflowWrap: 'anywhere' }}>{label}</Typography>
          <IconButton aria-label={t('moveUp', { name: label })} disabled={disabled || index === 0} onClick={() => onChange(orderedItem(selected, index, -1))}><ArrowUpward /></IconButton>
          <IconButton aria-label={t('moveDown', { name: label })} disabled={disabled || index === selected.length - 1} onClick={() => onChange(orderedItem(selected, index, 1))}><ArrowDownward /></IconButton>
          <IconButton aria-label={t('detach', { name: label })} disabled={disabled} onClick={() => onChange(selected.filter((_, i) => i !== index))}><Close /></IconButton>
        </Stack>
      </Paper>;
    })}
    {creating && <FilterDefinitionDialog onClose={() => setCreating(false)} onSave={(definition: FilterDraft) => {
      onChange([...selected, { definition }]);
      setCreating(false);
    }} />}
  </Stack>;
}
