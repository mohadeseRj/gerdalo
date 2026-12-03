'use client';

import { useEffect, useId, useState } from 'react';
import { Alert, Autocomplete, Button, LinearProgress, Stack, TextField } from '@mui/material';
import { useTranslations } from 'next-intl';
import { quickTagTranslation } from '@/lib/taxonomy-form';
import { designerTaxonomyService, type TaxonomyEntry, type TaxonomyKind } from '@/services/taxonomyService';

type Props = {
  selection: { collection_ids: number[]; tag_ids: number[] };
  onChange: (selection: Partial<Props['selection']>) => void;
  errors: Record<string, string[]>;
  disabled: boolean;
};

const kinds = [['collections', 'collection_ids'], ['tags', 'tag_ids']] as const;

export default function ProductTaxonomyFields({ selection, onChange, errors, disabled }: Props) {
  const t = useTranslations('taxonomyPanel');
  const id = useId();
  const [choices, setChoices] = useState<Record<TaxonomyKind, TaxonomyEntry[]>>();
  const [name, setName] = useState('');
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);
  const [quickError, setQuickError] = useState(false);
  const [notice, setNotice] = useState(false);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    const abort = new AbortController();
    async function all(type: TaxonomyKind) {
      const entries: TaxonomyEntry[] = [];
      let page = 1;
      let lastPage: number;
      do {
        const result = await designerTaxonomyService.list(type, new URLSearchParams({ page: String(page) }), abort.signal);
        entries.push(...result.data);
        lastPage = result.last_page;
        page++;
      } while (page <= lastPage);
      return entries;
    }
    setFailed(false);
    Promise.all([all('collections'), all('tags')])
      .then(([collections, tags]) => { if (!abort.signal.aborted) setChoices({ collections, tags }); })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [revision]);

  async function createTag() {
    if (!choices || disabled || creating) return;
    const translation = quickTagTranslation(name);
    setQuickError(!translation);
    setNotice(false);
    if (!translation) return;

    setCreating(true);
    try {
      const { data } = await designerTaxonomyService.save('tags', { translations: { fa: translation } }, '');
      setChoices({ ...choices, tags: [...choices.tags, data] });
      onChange({ tag_ids: [...selection.tag_ids, data.id] });
      setName('');
      setNotice(true);
    } catch {
      setQuickError(true);
    } finally {
      setCreating(false);
    }
  }

  if (failed) return <Alert severity="error" action={<Button onClick={() => setRevision(value => value + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>;
  if (!choices) return <LinearProgress aria-label={t('loading')} />;
  return <Stack spacing={2} aria-busy={creating}>
    {kinds.map(([kind, field]) => {
      const invalid = Object.keys(errors).some(key => key === field || key.startsWith(field + '.'));
      return <Autocomplete key={kind} id={id + '-' + kind} multiple options={choices[kind]} disabled={disabled || creating}
        value={choices[kind].filter(row => selection[field].includes(row.id))}
        getOptionLabel={row => row.translations.fa?.name || row.translations.en?.name || `#${row.id}`}
        isOptionEqualToValue={(left, right) => left.id === right.id}
        noOptionsText={t('empty')} onChange={(_, rows) => onChange({ [field]: rows.map(row => row.id) })}
        renderInput={params => <TextField {...params} label={t(kind)} error={invalid} helperText={invalid ? t('fieldError') : undefined} />} />;
    })}
    <TextField id={id + '-quick'} label={t('quickTag')} disabled={disabled || creating} value={name}
      error={quickError} helperText={quickError ? t('fieldError') : t('quickTagHelp')}
      onChange={event => { setName(event.target.value); setQuickError(false); setNotice(false); }}
      onKeyDown={event => {
        if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
          event.preventDefault();
          void createTag();
        }
      }} />
    {notice && <Alert severity="success">{t('quickTagCreated')}</Alert>}
  </Stack>;
}
