'use client';

import { useCallback, useEffect, useId, useState, type FormEvent } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { JalaliDateTimePicker } from '@/components/common/JalaliDatePicker';
import PanelConfirmDialog from "@/components/panel/PanelConfirmDialog";
import PanelLanguageTabs from "@/components/panel/PanelLanguageTabs";
import { usePanelUnsaved } from '@/components/panel/usePanelUnsaved';
import { ApiError } from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { tehranClock, tehranMoment } from '@/lib/tehran-time';
import type { AdminLanguage } from '@/services/catalogAdminService';
import {
  type TaxonomyService, type TaxonomyOwnerSearch, type TaxonomyDesigner, type TaxonomyDetail, type TaxonomyInput, type TaxonomyKind, type TaxonomyTranslation,
} from '@/services/taxonomyService';
import CollectionPreview from './CollectionPreview';
import SortableProducts from './SortableProducts';
import TaxonomyLookup from './TaxonomyLookup';

type Props = {
  service: TaxonomyService;
  loadDesigners?: TaxonomyOwnerSearch;
  type: TaxonomyKind;
  permissions?: string[];
  languages: AdminLanguage[];
  locale: string;
  initial?: TaxonomyDetail;
  close: () => void;
  complete: (result: 'saved' | 'deleted') => void;
};

const designerName = (designer: TaxonomyDesigner) => `${designer.first_name} ${designer.last_name}`;

export default function TaxonomyEditor({ service, loadDesigners, type, permissions, languages, locale, initial, close, complete }: Props) {
  const admin = !!loadDesigners;
  const t = useTranslations('taxonomyPanel');
  const deletion = useTranslations('common.catalogDeletion');
  const id = useId();
  // A name that waits for approval is what the designer is editing, not the live one.
  const [translations, setTranslations] = useState<Record<string, TaxonomyTranslation>>(() => {
    const rows: Record<string, TaxonomyTranslation> = { ...initial?.translations };
    if (!admin) Object.entries(initial?.proposal?.names ?? {}).forEach(([code, name]) => { rows[code] = { ...rows[code], name }; });
    return rows;
  });
  const [startsAt, setStartsAt] = useState(tehranClock(initial?.starts_at));
  const [endsAt, setEndsAt] = useState(tehranClock(initial?.ends_at));
  const [seo, setSeo] = useState(initial?.seo ?? {});
  const [stopReason, setStopReason] = useState(initial?.stop_reason ?? '');
  const [preview, setPreview] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tab, setTab] = useState(locale);
  const [owner, setOwner] = useState<TaxonomyDesigner | null>(initial?.designer ?? null);
  const [members, setMembers] = useState(initial?.products ?? []);
  const [active, setActive] = useState(initial?.is_active ?? true);
  const [blocked, setBlocked] = useState(initial?.is_blocked ?? false);
  const [position, setPosition] = useState(String(initial?.position ?? 0));
  const [image, setImage] = useState<File>();
  const [imagePreview, setImagePreview] = useState<string>();
  useEffect(() => {
    if (!image) {
      setImagePreview(undefined);
      return;
    }
    const url = URL.createObjectURL(image);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  const [removeImage, setRemoveImage] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const closeForm = usePanelUnsaved(dirty, close, t('unsaved'));
  const collection = type === 'collections';
  const moderateOwner = admin && initial?.designer_id != null;
  // The team only looks at a designer's collection and can stop it (F-455).
  const readOnly = collection && moderateOwner;
  const studioCollection = collection && !admin;
  const gerdalo = collection && admin && !moderateOwner;
  const can = (op: string) => !admin || hasPermission(permissions, 'catalog.taxonomies.' + op);
  const canEdit = initial ? can('update') : can('create');
  const canSave = initial ? ['update', 'publish', 'moderate', 'membership', 'image'].some(can) : canEdit;
  const disabled = busy || !canSave;
  const designerId = owner?.id;
  const loadProducts = useCallback((query: URLSearchParams, signal: AbortSignal) => {
    if (designerId) query.set('designer_id', String(designerId));
    return service.products(type, query, signal);
  }, [service, designerId, type]);
  const updateTranslation = (code: string, patch: TaxonomyTranslation) => {
    setTranslations(current => ({ ...current, [code]: { ...current[code], ...patch } }));
    setDirty(true);
  };
  const fieldError = (key: string) => errors[key] || Object.keys(errors).some(field => field.startsWith(key + '.')) ? t('fieldError') : undefined;
  const reason = (key: string) => {
    if (!errors[key]) return fieldError(key);
    if (key === 'product_ids') return t(errors[key][0].includes('three') ? 'needsProducts' : 'publishedOnly');
    return t(key === 'image' ? 'needsCover' : key === 'limit' ? 'limitReached' : key === 'ends_at' ? 'endsAfterStart' : 'fieldError');
  };
  const fail = (failure: unknown) => {
    if (failure instanceof ApiError && failure.errors) setErrors(failure.errors);
    setError(failure instanceof ApiError
      ? t(failure.status === 409 ? 'conflict' : failure.status === 403 ? 'forbidden' : failure.status === 422 ? 'validation' : 'error')
      : t('error'));
  };

  async function review(action: 'submit' | 'withdraw') {
    if (!initial) return;
    setBusy(true);
    setErrors({});
    setError('');
    try {
      await service.review(initial.id, action, initial.version);
      complete('saved');
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    // "Publish" is the same save with every named language marked as published (F-451).
    const publish = (event.nativeEvent as SubmitEvent).submitter?.getAttribute('value') === 'publish';
    setBusy(true);
    setErrors({});
    setError('');
    const input: TaxonomyInput = initial ? { version: initial.version } : {};
    if (!initial && admin && !collection) input.designer_id = owner?.id ?? null;
    if (studioCollection) {
      input.translations = Object.fromEntries(languages.filter(language => language.code in translations)
        .map(({ code }) => [code, { name: translations[code].name, description: translations[code].description }]));
    } else if (!readOnly && (canEdit || can('publish'))) {
      const onLanguages = Object.fromEntries(languages.filter(language => language.code in translations)
        .map(({ code }) => {
          const value = translations[code];
          return [code, {
            ...(canEdit ? { name: value.name, slug: value.slug, ...(collection ? { description: value.description } : {}) } : {}),
            ...(can('publish') ? { status: publish && value.name?.trim() ? 'published' : value.status, published_at: value.published_at } : {}),
          }];
        }));
      if (!initial || Object.keys(onLanguages).length) input.translations = onLanguages;
    }
    if (!moderateOwner && can('moderate') && active !== (initial?.is_active ?? true)) input.is_active = active;
    if (admin && initial?.designer_id && can('moderate') && (blocked !== initial.is_blocked || (blocked && stopReason !== (initial.stop_reason ?? '')))) {
      input.is_blocked = blocked;
      if (collection) input.stop_reason = stopReason;
    }
    if (gerdalo && canEdit) {
      if (startsAt !== tehranClock(initial?.starts_at)) input.starts_at = tehranMoment(startsAt);
      if (endsAt !== tehranClock(initial?.ends_at)) input.ends_at = tehranMoment(endsAt);
      if (JSON.stringify(seo) !== JSON.stringify(initial?.seo ?? {})) input.seo = seo;
    }
    if (gerdalo && canEdit && position !== String(initial?.position ?? 0)) input.position = Number(position);
    if (!readOnly && can('membership') && (initial || members.length)) input.product_ids = members.map(row => row.id);
    if (!readOnly && can('image') && removeImage) input.remove_image = true;
    try {
      await service.save(type, input, locale, initial?.id, image);
      complete('saved');
    } catch (failure) {
      fail(failure);
    } finally {
      setBusy(false);
    }
  }

  async function destroy() {
    if (!initial || (!collection && !window.confirm(t('deleteConfirm')))) return;
    setBusy(true);
    setError('');
    try {
      await service.destroy(type, initial.id, initial.version);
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
      {errors.limit && <Alert severity="error">{t('limitReached')}</Alert>}
      {collection && initial?.is_blocked && initial.stop_reason && <Alert severity="error">{t('stopped', { reason: initial.stop_reason })}</Alert>}
      {collection && initial?.designer_id != null && <>
        {initial.review_status === 'pending' && <Alert severity="info">{t(initial.published_at ? 'changePending' : 'firstPending')}</Alert>}
        {initial.review_status === 'changes' && <Alert severity="warning">{t('changes', { reason: initial.review_note ?? '' })}</Alert>}
      </>}
      {studioCollection && !initial?.published_at && <Alert severity="info">{t('publishRules')}</Alert>}
      {studioCollection && initial?.published_at && <Alert severity="info">{t('approvalRules')}</Alert>}
      {loadDesigners && (!collection || moderateOwner) && <>
        <Typography>{t('designer')} · {owner ? designerName(owner) : collection ? t('admin') : t('empty')}</Typography>
        {!initial && canEdit && <>
          <TaxonomyLookup label={t('designerSearch')} load={loadDesigners} name={designerName} disabled={disabled}
            onSelect={value => { setOwner(value); setMembers([]); setDirty(true); }} />
          {collection && owner && <Button onClick={() => { setOwner(null); setMembers([]); setDirty(true); }}>{t('admin')}</Button>}
        </>}
        {fieldError('designer_id') && <Alert severity="error">{t('fieldError')}</Alert>}
      </>}
      {!collection && <PanelLanguageTabs id={id} active={tab} label={t('languages')} onChange={setTab}
        languages={languages.map(({ code, name }) => ({
          code, name: name + (fieldError('translations.' + code) ? ' · ' + t('invalidTab')
            : collection && !translations[code]?.name?.trim() ? ' · ' + t('untranslated') : ''),
        }))} />}
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      {languages.map(({ code, direction }) => {
        const translation = translations[code] ?? {};
        const prefix = 'translations.' + code + '.';
        const fields = studioCollection ? ['name', 'description'] as const
          : collection ? ['name', 'slug', 'description'] as const : ['name', 'slug'] as const;
        return <Box key={code} sx={{ flex: 1, minWidth: 0 }} role={collection ? undefined : "tabpanel"} hidden={!collection && tab !== code} dir={direction} lang={code}
          id={`${id}-panel-${code}`} aria-labelledby={collection ? undefined : `${id}-tab-${code}`}>
          {collection && <Typography fontWeight={700} mb={1}>{languages.find(row => row.code === code)?.name}</Typography>}
          <Stack spacing={2}>
            {fields.map(field => <TextField key={field} id={`${id}-${code}-${field}`} label={t(field)}
              disabled={disabled || !canEdit || readOnly} value={translation[field] ?? ''} multiline={field === 'description'}
              minRows={field === 'description' ? 3 : undefined} error={Boolean(fieldError(prefix + field))}
              helperText={fieldError(prefix + field) || (collection && !translation[field]?.trim() ? t('untranslated') : undefined)} onChange={event => updateTranslation(code, { [field]: event.target.value })} />)}
            {!studioCollection && <TextField id={`${id}-${code}-status`} select label={t('publication')} value={translation.status ?? 'draft'}
              disabled={disabled || !can('publish') || readOnly} error={Boolean(fieldError(prefix + 'status'))} helperText={fieldError(prefix + 'status')}
              onChange={event => updateTranslation(code, { status: event.target.value === 'published' ? 'published' : 'draft' })}>
              <MenuItem value="draft">{t('draft')}</MenuItem>
              <MenuItem value="published">{t('published')}</MenuItem>
            </TextField>}
            {gerdalo && (['title', 'description'] as const).map(field => <TextField key={field} id={`${id}-${code}-seo-${field}`}
              label={t(field === 'title' ? 'seoTitle' : 'seoDescription')} disabled={disabled || !canEdit}
              placeholder={field === 'title' ? translation.name ?? undefined : translation.description?.replace(/<[^>]*>/g, ' ').trim().slice(0, 160) || translation.name || undefined}
              value={seo[code]?.[field] ?? ''} multiline={field === 'description'}
              onChange={event => { setSeo(current => ({ ...current, [code]: { ...current[code], [field]: event.target.value } })); setDirty(true); }} />)}
          </Stack>
        </Box>;
      })}
      </Stack>
      <Stack direction="row" gap={2} flexWrap="wrap">
        <FormControlLabel label={t('active')} control={<Checkbox checked={active} disabled={disabled || moderateOwner || !can('moderate')}
          onChange={event => { setActive(event.target.checked); setDirty(true); }} />} />
        {(admin && initial?.designer_id || blocked) && <FormControlLabel label={t('blocked')}
          control={<Checkbox checked={blocked} disabled={disabled || !admin || !can('moderate')}
            onChange={event => { setBlocked(event.target.checked); setDirty(true); }} />} />}
      </Stack>
      {readOnly && blocked && <TextField id={id + '-stop'} label={t('stopReason')} value={stopReason} required multiline
        disabled={busy || !can('moderate')} error={Boolean(fieldError('stop_reason'))}
        onChange={event => { setStopReason(event.target.value); setDirty(true); }} />}
      {gerdalo && <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
        {([['starts_at', startsAt, setStartsAt], ['ends_at', endsAt, setEndsAt]] as const).map(([key, value, set]) =>
          <JalaliDateTimePicker key={key} size="medium" label={t(key)} value={value} disabled={disabled || !canEdit}
            error={Boolean(fieldError(key))} helperText={reason(key) ?? t('tehranTime')}
            onChange={next => { set(next); setDirty(true); }} />)}
      </Stack>}
      {collection && <>
        {gerdalo && <TextField id={id + '-position'} type="number" label={t('position')} value={position} disabled={disabled || !canEdit}
          slotProps={{ htmlInput: { min: 0, max: 1000000, step: 1 } }} error={Boolean(fieldError('position'))} helperText={fieldError('position')}
          onChange={event => { setPosition(event.target.value); setDirty(true); }} />}
        {initial?.image_url && !removeImage && <Box component="img" src={initial.image_url} alt={t('image')}
          sx={{ maxWidth: 240, maxHeight: 180, objectFit: 'contain' }} />}
        {initial?.proposal?.image_url && <Stack spacing={0.5}>
          <Typography variant="body2">{t('proposedImage')}</Typography>
          <Box component="img" src={initial.proposal.image_url} alt={t('proposedImage')} sx={{ maxWidth: 240, maxHeight: 180, objectFit: 'contain' }} />
        </Stack>}
        {!readOnly && <Stack spacing={1}>
          <label htmlFor={id + '-image'}>{t('image')}</label>
          <input id={id + '-image'} type="file" accept="image/png,image/jpeg,image/webp" disabled={disabled || !can('image')}
            aria-describedby={fieldError('image') ? id + '-image-error' : undefined}
            onChange={event => { setImage(event.target.files?.[0]); setRemoveImage(false); setDirty(true); }} />
          {fieldError('image') && <Typography id={id + '-image-error'} color="error">{reason('image')}</Typography>}
          {initial?.image_url && <FormControlLabel label={t('removeImage')} control={<Checkbox checked={removeImage}
            disabled={disabled || !can('image') || Boolean(image)} onChange={event => { setRemoveImage(event.target.checked); setDirty(true); }} />} />}
        </Stack>}
      </>}
      <Typography component="h3" variant="subtitle1">{t('products')}</Typography>
      {fieldError('product_ids') && <Alert severity="error">{reason('product_ids')}</Alert>}
      {members.length === 0 && <Typography>{t('memberEmpty')}</Typography>}
      {collection && members.length > 0 && <SortableProducts items={members} removable={!readOnly}
        disabled={disabled || readOnly || !can('membership')} onChange={rows => { setMembers(rows); setDirty(true); }} />}
      {!collection && members.length > 0 && <Stack component="ul" spacing={1} sx={{ m: 0, ps: 3 }}>
        {members.map(product => <li key={product.id}>
          <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
            <Typography>{product.name}</Typography>
            <Button size="small" color="error" aria-label={t('removeProduct', { name: product.name })} disabled={disabled || !can('membership')}
              onClick={() => { setMembers(current => current.filter(row => row.id !== product.id)); setDirty(true); }}>{t('delete')}</Button>
          </Stack>
        </li>)}
      </Stack>}
      {!readOnly && <TaxonomyLookup key={designerId ?? 'no-owner'} label={t('productSearch')} load={loadProducts} name={product => product.name}
        disabled={disabled || !can('membership') || (admin && !collection && !owner)} exclude={members.map(row => row.id)}
        onSelect={product => { setMembers(current => [...current, product]); setDirty(true); }} />}
      <Stack direction="row" gap={1} flexWrap="wrap">
        {canSave && <Button type="submit" variant="contained" loading={busy} disabled={!dirty}>{t('save')}</Button>}
        {gerdalo && can('publish') && !initial?.published_at && <Button type="submit" value="publish" variant="outlined" disabled={busy}>{t('publish')}</Button>}
        {studioCollection && initial && !initial.is_blocked && initial.review_status !== 'pending' && (!initial.published_at || initial.proposal)
          && <Button variant="outlined" disabled={busy || dirty} onClick={() => void review('submit')}>{t('submit')}</Button>}
        {studioCollection && initial?.review_status && <Button disabled={busy || dirty} onClick={() => void review('withdraw')}>{t('withdraw')}</Button>}
        {collection && languages.map(({ code, name }) => <Button key={code} disabled={busy}
          onClick={() => { setTab(code); setPreview(true); }}>{t('preview')} · {name}</Button>)}
        <Button onClick={closeForm} disabled={busy}>{t('close')}</Button>
        {initial && can('delete') && <Button color="error" disabled={busy} onClick={() => collection ? setConfirmDelete(true) : void destroy()}>{t('delete')}</Button>}
      </Stack>
      {studioCollection && initial && dirty && <Typography variant="body2" color="text.secondary">{t('saveFirst')}</Typography>}
    </Stack>
    {preview && <CollectionPreview name={translations[tab]?.name ?? translations.fa?.name ?? ''}
      description={translations[tab]?.description ?? translations.fa?.description ?? ''}
      direction={languages.find(language => language.code === tab)?.direction ?? 'rtl'}
      image={removeImage ? null : imagePreview ?? initial?.proposal?.image_url ?? initial?.image_url ?? null} products={members} close={() => setPreview(false)} />}
    <PanelConfirmDialog open={confirmDelete} busy={busy} title={t('deleteTitle')}
      description={deletion('collection', { name: initial?.translations[locale]?.name || initial?.translations.fa?.name || `#${initial?.id}` })}
      cancel={t('close')} confirm={t('delete')} onCancel={() => setConfirmDelete(false)}
      onConfirm={() => { setConfirmDelete(false); void destroy(); }} />
  </Paper>;
}
