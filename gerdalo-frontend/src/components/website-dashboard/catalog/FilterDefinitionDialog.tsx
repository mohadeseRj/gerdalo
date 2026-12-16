'use client';

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import ArrowDownward from '@mui/icons-material/ArrowDownward';
import ArrowUpward from '@mui/icons-material/ArrowUpward';
import Close from '@mui/icons-material/Close';
import { useLocale, useTranslations } from 'next-intl';
import { useId, useState } from 'react';
import { orderedItem, type AttributeFilter, type FilterDraft, type FilterKind, type FilterLabels } from '@/services/catalogAttributesService';

const kinds: FilterKind[] = ['multi_select', 'numeric_range', 'boolean', 'color'];
const languages = ['fa', 'en'] as const;
const emptyOption = () => ({ labels: { fa: '', en: '' } });

export default function FilterDefinitionDialog({ initial, onSave, onClose }: {
  initial?: AttributeFilter;
  onSave: (definition: FilterDraft) => Promise<void> | void;
  onClose: () => void;
}) {
  const t = useTranslations('common.catalogAttributes');
  const locale = useLocale();
  const title = useId();
  const [draft, setDraft] = useState<FilterDraft>(initial ?? { kind: 'multi_select', labels: { fa: '', en: '' }, options: [emptyOption()] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const hasOptions = draft.kind === 'multi_select' && initial?.source !== 'variant_size';
  const validLabel = (labels: FilterLabels) => Object.values(labels).some(label => label?.trim());
  const valid = validLabel(draft.labels) && (!hasOptions || (draft.options.length > 0 && draft.options.every(option => validLabel(option.labels))));

  const submit = async () => {
    setBusy(true);
    setError(false);
    try {
      await onSave({ kind: draft.kind, labels: draft.labels, unit_code: draft.unit_code || null, options: hasOptions ? draft.options : [] });
    } catch {
      setError(true);
    } finally {
      setBusy(false);
    }
  };

  return <Dialog open fullWidth maxWidth="sm" lang={locale} dir={locale === 'fa' ? 'rtl' : 'ltr'} onClose={() => !busy && onClose()} aria-labelledby={title}>
    <DialogTitle id={title}>{t(initial ? 'edit' : 'create')}</DialogTitle>
    <DialogContent>
      <Stack spacing={2} sx={{ pt: 1 }}>
        {languages.map(code => <TextField key={code} label={t(code)} disabled={busy} value={draft.labels[code] ?? ''}
          slotProps={{ htmlInput: { dir: code === 'fa' ? 'rtl' : 'ltr', maxLength: 80 } }}
          onChange={event => setDraft(value => ({ ...value, labels: { ...value.labels, [code]: event.target.value } }))} />)}
        <TextField select label={t('kind')} disabled={busy || !!initial} value={draft.kind}
          onChange={event => setDraft(value => ({ ...value, kind: event.target.value as FilterKind }))}>
          {kinds.map(kind => <MenuItem key={kind} value={kind}>{t(kind)}</MenuItem>)}
        </TextField>
        {(draft.kind === 'color' || initial?.source === 'variant_size') && <Typography color="text.secondary">{t('automatic')}</Typography>}
        {draft.kind === 'numeric_range' && <TextField label={t('unit')} disabled={busy} value={draft.unit_code ?? ''}
          slotProps={{ htmlInput: { maxLength: 24 } }} onChange={event => setDraft(value => ({ ...value, unit_code: event.target.value }))} />}
        {hasOptions && <>
          {draft.options.map((option, index) => <Stack key={option.id ?? `new-${index}`} spacing={1} sx={{ p: 1, border: 1, borderColor: 'divider', borderRadius: 2 }}>
            {languages.map(code => <TextField key={code} label={t('optionLabel', { number: index + 1, language: t(code) })}
              disabled={busy} value={option.labels[code] ?? ''} slotProps={{ htmlInput: { dir: code === 'fa' ? 'rtl' : 'ltr', maxLength: 80 } }}
              onChange={event => setDraft(value => ({ ...value, options: value.options.map((item, i) => i === index
                ? { ...item, labels: { ...item.labels, [code]: event.target.value } } : item) }))} />)}
            <Stack direction="row" alignSelf="end">
              <IconButton aria-label={t('moveUp', { name: index + 1 })} disabled={busy || index === 0}
                onClick={() => setDraft(value => ({ ...value, options: orderedItem(value.options, index, -1) }))}><ArrowUpward /></IconButton>
              <IconButton aria-label={t('moveDown', { name: index + 1 })} disabled={busy || index === draft.options.length - 1}
                onClick={() => setDraft(value => ({ ...value, options: orderedItem(value.options, index, 1) }))}><ArrowDownward /></IconButton>
              <IconButton aria-label={t('removeOption', { number: index + 1 })} disabled={busy}
                onClick={() => setDraft(value => ({ ...value, options: value.options.filter((_, i) => i !== index) }))}><Close /></IconButton>
            </Stack>
          </Stack>)}
          <Button sx={{ alignSelf: 'start' }} disabled={busy || draft.options.length >= 25}
            onClick={() => setDraft(value => ({ ...value, options: [...value.options, emptyOption()] }))}>{t('addOption')}</Button>
        </>}
        {error && <Alert severity="error">{t('saveError')}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button onClick={onClose} disabled={busy}>{t('cancel')}</Button>
      <Button variant="contained" loading={busy} disabled={!valid} onClick={() => void submit()}>{t('save')}</Button>
    </DialogActions>
  </Dialog>;
}
