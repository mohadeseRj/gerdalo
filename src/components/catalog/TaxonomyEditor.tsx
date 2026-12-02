'use client';

import { useCallback, useId, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useCatalogUnsaved } from '@/components/website-dashboard/catalog/useCatalogUnsaved';
import { ApiError } from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { moveTaxonomyProduct } from '@/lib/taxonomy-form';
import type { AdminLanguage } from '@/services/catalogAdminService';
import {
  taxonomyService, type TaxonomyDesigner, type TaxonomyDetail, type TaxonomyInput, type TaxonomyKind, type TaxonomyTranslation,
} from '@/services/taxonomyService';
import TaxonomyLookup from './TaxonomyLookup';

type Props = {
  admin: boolean;
  type: TaxonomyKind;
  permissions?: string[];
  languages: AdminLanguage[];
  locale: string;
  initial?: TaxonomyDetail;
  close: () => void;
  complete: (result: 'saved' | 'deleted') => void;
};

const designerName = (designer: TaxonomyDesigner) => `${designer.first_name} ${designer.last_name}`;

export default function TaxonomyEditor({ admin, type, permissions, languages, locale, initial, close, complete }: Props) {
  const t = useTranslations('taxonomyPanel');
  const id = useId();
  const [translations, setTranslations] = useState(initial?.translations ?? {});
  const [tab, setTab] = useState(locale);
  const [owner, setOwner] = useState<TaxonomyDesigner | null>(initial?.designer ?? null);
  const [members, setMembers] = useState(initial?.products ?? []);
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [blocked, setBlocked] = useState(initial?.is_blocked ?? false);
  const [position, setPosition] = useState(String(initial?.position ?? 0));
  const [image, setImage] = useState<File>();
  const [removeImage, setRemoveImage] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const closeForm = useCatalogUnsaved(dirty, close, t('unsaved'));
  const collection = type === 'collections';
  const moderateOwner = admin && initial?.designer_id != null;
  const can = (op: string) => !admin || hasPermission(permissions, 'catalog.taxonomies.' + op);
  const canEdit = initial ? can('update') : can('create');
  const canSave = initial ? ['update', 'publish', 'moderate', 'membership', 'image'].some(can) : canEdit;
  const disabled = busy || !canSave;
  const designerId = owner?.id;
  const loadProducts = useCallback((query: URLSearchParams, signal: AbortSignal) => {
    if (designerId) query.set('designer_id', String(designerId));
    return taxonomyService.products(admin, type, query, signal);
  }, [admin, designerId, type]);
  const loadDesigners = useCallback((query: URLSearchParams, signal: AbortSignal) => taxonomyService.designers(query, signal), []);
  const updateTranslation = (code: string, patch: TaxonomyTranslation) => {
    setTranslations(current => ({ ...current, [code]: { ...current[code], ...patch } }));
    setDirty(true);
  };
  const fieldError = (key: string) => errors[key] || Object.keys(errors).some(field => field.startsWith(key + '.')) ? t('fieldError') : undefined;
  const fail = (failure: unknown) => {
    if (failure instanceof ApiError && failure.errors) setErrors(failure.errors);
    setError(failure instanceof ApiError
      ? t(failure.status === 409 ? 'conflict' : failure.status === 403 ? 'forbidden' : failure.status === 422 ? 'validation' : 'error')
      : t('error'));
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setError('');
    const input: TaxonomyInput = initial ? { version: initial.version } : {};
    if (!initial && admin) input.designer_id = owner?.id ?? null;
    if (canEdit || can('publish')) {
      const onLanguages = Object.fromEntries(languages.filter(language => language.code in translations)
        .map(({ code }) => {
          const value = translations[code];
          return [code, {
            ...(canEdit ? { name: value.name, slug: value.slug, ...(collection ? { description: value.description } : {}) } : {}),
            ...(can('publish') ? { status: value.status, published_at: value.published_at } : {}),
          }];
        }));
      if (!initial || Object.keys(onLanguages).length) input.translations = onLanguages;
    }
    if (!moderateOwner && can('moderate') && active !== (initial?.is_active ?? true)) input.is_active = active;
    if (admin && initial?.designer_id && can('moderate') && blocked !== initial.is_blocked) input.is_blocked = blocked;
    if (collection && admin && canEdit && position !== String(initial?.position ?? 0)) input.position = Number(position);
    if (can('membership') && (initial || members.length)) input.product_ids = members.map(row => row.id);
    if (can('image') && removeImage) input.remove_image = true;
    try {
      await taxonomyService.save(admin, type, input, locale, initial?.id, image);
      complete('saved');
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  async function destroy() {
    if (!initial || !window.confirm(t('deleteConfirm'))) return;
    setBusy(true);
    setError('');
    try {
      await taxonomyService.destroy(admin, type, initial.id, initial.version);
      complete('deleted');
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  return <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack component="form" spacing={2} onSubmit={save} aria-busy={busy}>
      <Typography component="h2" variant="h6">{t(initial ? 'edit' : 'add')}</Typography>
      {error && <Alert severity="error" role="alert">{error}</Alert>}
      {errors.translations && <Alert severity="error">{t('fieldError')}</Alert>}
      {admin && <>
        <Typography>{t('designer')} · {owner ? designerName(owner) : collection ? t('admin') : t('empty')}</Typography>
        {!initial && canEdit && <>
          <TaxonomyLookup label={t('designerSearch')} load={loadDesigners} name={designerName} disabled={disabled}
            onSelect={value => { setOwner(value); setMembers([]); setDirty(true); }} />
          {collection && owner && <Button onClick={() => { setOwner(null); setMembers([]); setDirty(true); }}>{t('admin')}</Button>}
        </>}
        {fieldError('designer_id') && <Alert severity="error">{t('fieldError')}</Alert>}
      </>}
      <Tabs value={tab} onChange={(_, value) => setTab(value)} variant="scrollable" aria-label={t('languages')} selectionFollowsFocus>
        {languages.map(language => <Tab key={language.code} id={`${id}-tab-${language.code}`}
          aria-controls={`${id}-panel-${language.code}`} value={language.code}
          label={language.name + (fieldError('translations.' + language.code) ? ' · ' + t('invalidTab') : '')} />)}
      </Tabs>
      {languages.map(({ code, direction }) => {
        const translation = translations[code] ?? {};
        const prefix = 'translations.' + code + '.';
        const fields = collection ? ['name', 'slug', 'description'] as const : ['name', 'slug'] as const;
        return <Box key={code} role="tabpanel" hidden={tab !== code} dir={direction} lang={code}
          id={`${id}-panel-${code}`} aria-labelledby={`${id}-tab-${code}`}>
          <Stack spacing={2}>
            {fields.map(field => <TextField key={field} id={`${id}-${code}-${field}`} label={t(field)}
              disabled={disabled || !canEdit} value={translation[field] ?? ''} multiline={field === 'description'}
              minRows={field === 'description' ? 3 : undefined} error={Boolean(fieldError(prefix + field))}
              helperText={fieldError(prefix + field)} onChange={event => updateTranslation(code, { [field]: event.target.value })} />)}
            <TextField id={`${id}-${code}-status`} select label={t('publication')} value={translation.status ?? 'draft'}
              disabled={disabled || !can('publish')} error={Boolean(fieldError(prefix + 'status'))} helperText={fieldError(prefix + 'status')}
              onChange={event => updateTranslation(code, { status: event.target.value === 'published' ? 'published' : 'draft' })}>
              <MenuItem value="draft">{t('draft')}</MenuItem>
              <MenuItem value="published">{t('published')}</MenuItem>
            </TextField>
          </Stack>
        </Box>;
      })}
      <Stack direction="row" gap={2} flexWrap="wrap">
        <FormControlLabel label={t('active')} control={<Checkbox checked={active} disabled={disabled || moderateOwner || !can('moderate')}
          onChange={event => { setActive(event.target.checked); setDirty(true); }} />} />
        {(admin && initial?.designer_id || blocked) && <FormControlLabel label={t('blocked')}
          control={<Checkbox checked={blocked} disabled={disabled || !admin || !can('moderate')}
            onChange={event => { setBlocked(event.target.checked); setDirty(true); }} />} />}
      </Stack>
      {collection && <>
        {admin && <TextField id={id + '-position'} type="number" label={t('position')} value={position} disabled={disabled || !canEdit}
          slotProps={{ htmlInput: { min: 0, max: 1000000, step: 1 } }} error={Boolean(fieldError('position'))} helperText={fieldError('position')}
          onChange={event => { setPosition(event.target.value); setDirty(true); }} />}
        {initial?.image_url && !removeImage && <Box component="img" src={initial.image_url} alt={t('image')}
          sx={{ maxWidth: 240, maxHeight: 180, objectFit: 'contain' }} />}
        <Stack spacing={1}>
          <label htmlFor={id + '-image'}>{t('image')}</label>
          <input id={id + '-image'} type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled || !can('image')}
            aria-describedby={fieldError('image') ? id + '-image-error' : undefined}
            onChange={event => { setImage(event.target.files?.[0]); setRemoveImage(false); setDirty(true); }} />
          {fieldError('image') && <Typography id={id + '-image-error'} color="error">{t('fieldError')}</Typography>}
          {initial?.image_url && <FormControlLabel label={t('removeImage')} control={<Checkbox checked={removeImage}
            disabled={disabled || !can('image') || Boolean(image)} onChange={event => { setRemoveImage(event.target.checked); setDirty(true); }} />} />}
        </Stack>
      </>}
      <Typography component="h3" variant="subtitle1">{t('products')}</Typography>
      {fieldError('product_ids') && <Alert severity="error">{t('fieldError')}</Alert>}
      {members.length === 0 && <Typography>{t('memberEmpty')}</Typography>}
      {members.length > 0 && <Stack component={collection ? 'ol' : 'ul'} spacing={1} sx={{ m: 0, ps: 3 }}>
        {members.map((product, index) => <li key={product.id}>
          <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
            <Typography>{product.name}</Typography>
            {collection && ([-1, 1] as const).map(direction => <Button key={direction} size="small"
              aria-label={t(direction === -1 ? 'up' : 'down', { name: product.name })}
              disabled={disabled || !can('membership') || index + direction < 0 || index + direction >= members.length}
              onClick={() => { setMembers(current => moveTaxonomyProduct(current, index, direction)); setDirty(true); }}>
              {direction === -1 ? '↑' : '↓'}
            </Button>)}
            <Button size="small" color="error" aria-label={t('removeProduct', { name: product.name })} disabled={disabled || !can('membership')}
              onClick={() => { setMembers(current => current.filter(row => row.id !== product.id)); setDirty(true); }}>{t('delete')}</Button>
          </Stack>
        </li>)}
      </Stack>}
      <TaxonomyLookup key={designerId ?? 'no-owner'} label={t('productSearch')} load={loadProducts} name={product => product.name}
        disabled={disabled || !can('membership') || (admin && !collection && !owner)} exclude={members.map(row => row.id)}
        onSelect={product => { setMembers(current => [...current, product]); setDirty(true); }} />
      <Stack direction="row" gap={1} flexWrap="wrap">
        {canSave && <Button type="submit" variant="contained" loading={busy} disabled={!dirty}>{t('save')}</Button>}
        <Button onClick={closeForm} disabled={busy}>{t('close')}</Button>
        {initial && can('delete') && <Button color="error" disabled={busy} onClick={() => void destroy()}>{t('delete')}</Button>}
      </Stack>
    </Stack>
  </Paper>;
}
