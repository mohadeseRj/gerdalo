'use client';

import { Alert, Autocomplete, Button, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { catalogAttributesService, filterLabel, type AttributeFilter, type AttributeValue } from '@/services/catalogAttributesService';
import CatalogAttributeLanguage from './CatalogAttributeLanguage';

export function useProductAttributeFields(path: string | null) {
  const [revision, setRevision] = useState(0);
  const [response, setResponse] = useState<{ path: string; fields: AttributeFilter[]; error: boolean; revision: number }>();
  const selected = response?.path === path && response.revision === revision ? response : undefined;
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    catalogAttributesService.fields(path, controller.signal).then(fields => {
      if (!controller.signal.aborted) setResponse({ path, fields, error: false, revision });
    }).catch(() => {
      if (!controller.signal.aborted) setResponse({ path, fields: [], error: true, revision });
    });
    return () => controller.abort();
  }, [path, revision]);

  return { fields: selected?.fields ?? [], loading: !!path && !selected, error: selected?.error ?? false, retry: () => setRevision(value => value + 1) };
}

type Props = {
  state: ReturnType<typeof useProductAttributeFields>;
  saved?: AttributeValue[];
  changes?: AttributeValue[];
  errors: Record<string, string | string[]>;
  disabled?: boolean;
  onChange: (values: AttributeValue[]) => void;
};

export default function ProductAttributeFields(props: Props) {
  if (!props.state.fields.length) return <Fields {...props} />;
  return <CatalogAttributeLanguage><Fields {...props} /></CatalogAttributeLanguage>;
}

function Fields({ state, saved, changes, errors, disabled, onChange }: Props) {
  const t = useTranslations('common.catalogAttributes');
  const locale = useLocale();
  if (state.loading) return <LinearProgress aria-label={t('loading')} />;
  if (state.error) return <Alert severity="warning" action={<Button onClick={state.retry}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
  if (!state.fields.length) return null;

  function change(filterId: number, value: AttributeValue['value']) {
    onChange([...(changes ?? []).filter(entry => entry.filter_id !== filterId), { filter_id: filterId, value }]);
  }

  return <Stack component="fieldset" spacing={2} sx={{ m: 0, minWidth: 0, p: 2, border: 1, borderColor: 'divider', borderRadius: 2 }}>
    <Typography component="legend" variant="subtitle1">{t('attributes')}</Typography>
    {state.fields.map(field => {
      const current = changes?.find(entry => entry.filter_id === field.id) ?? saved?.find(entry => entry.filter_id === field.id);
      const value = current?.value;
      const label = filterLabel(field.labels, locale);
      const index = changes?.filter(entry => state.fields.some(item => item.id === entry.filter_id)).findIndex(entry => entry.filter_id === field.id) ?? -1;
      const invalid = Object.keys(errors).some(key => index >= 0 && key.startsWith(`attributes.${index}.`));
      const helperText = invalid ? t('invalidValue') : undefined;
      if (field.kind === 'multi_select') {
        return <Autocomplete key={field.id} multiple disabled={disabled} options={field.options}
          value={field.options.filter(option => Array.isArray(value) && value.includes(option.id))}
          isOptionEqualToValue={(option, selected) => option.id === selected.id}
          getOptionLabel={option => filterLabel(option.labels, locale)}
          onChange={(_, selected) => change(field.id, selected.map(option => option.id))}
          renderInput={params => <TextField {...params} label={label} error={invalid} helperText={helperText} />} />;
      }
      if (field.kind === 'boolean') {
        return <TextField key={field.id} select label={label} disabled={disabled} value={typeof value === 'boolean' ? String(value) : ''}
          error={invalid} helperText={helperText} onChange={event => change(field.id, event.target.value === '' ? null : event.target.value === 'true')}>
          <MenuItem value="">{t('unset')}</MenuItem>
          <MenuItem value="true">{t('yes')}</MenuItem>
          <MenuItem value="false">{t('no')}</MenuItem>
        </TextField>;
      }
      return <TextField key={field.id} label={field.unit_code ? `${label} (${field.unit_code})` : label} disabled={disabled}
        slotProps={{ htmlInput: { inputMode: 'decimal' } }} value={typeof value === 'string' ? value : ''}
        error={invalid} helperText={helperText} onChange={event => change(field.id, event.target.value || null)} />;
    })}
  </Stack>;
}
