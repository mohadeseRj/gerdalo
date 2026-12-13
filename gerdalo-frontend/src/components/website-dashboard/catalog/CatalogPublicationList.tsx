'use client';

import { useState } from 'react';
import { Alert, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { ApiError } from '@/lib/api-client';
import { type PublicationStatus, type Translations } from '@/lib/catalog-publication-form';
import {
  catalogAdminService, type AdminLanguage, type BulkResult, type CatalogResource, type VersionedItem,
} from '@/services/catalogAdminService';
import { publicationLabels, translationFieldLabel } from './CatalogTranslationsForm';

export type LanguageFilter = { locale: string; status: '' | PublicationStatus | 'incomplete' };
export type Selection = Record<number, VersionedItem>;
export const emptyLanguageFilter: LanguageFilter = { locale: '', status: '' };

export function addLanguageFilter(query: URLSearchParams, filter: LanguageFilter) {
  if (filter.locale && filter.status) {
    query.set('translation_locale', filter.locale);
    query.set('translation_status', filter.status);
  }
}

export function catalogApiMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 403) return 'مجوز انجام این عملیات را ندارید.';
    if (error.status === 409) return 'اطلاعات تغییر کرده است. فهرست را تازه‌سازی کنید و دوباره ویرایش کنید.';
    if (error.status === 422) return 'خطاهای فرم را برطرف کنید.';
    if (error.status === 0) return 'اتصال به سرور برقرار نشد.';
  }
  return 'انجام عملیات ممکن نشد. دوباره تلاش کنید.';
}

export function translationApiErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.errors) return {};
  return Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => {
    const message = messages[0] ?? '';
    if (message.includes('already been taken')) return [field, 'این نامک در همین زبان استفاده شده است.'];
    if (message.includes('required')) return [field, 'تکمیل این فیلد لازم است.'];
    if (field === 'translations') return [field, 'نام را در دست‌کم یک زبان وارد کنید.'];
    return [field, 'مقدار این فیلد معتبر نیست.'];
  }));
}

export function LanguageStates({ languages, translations }: { languages: AdminLanguage[]; translations: Translations }) {
  return <Stack direction="row" gap={0.5} flexWrap="wrap">
    {languages.map(({ code }) => {
      const status = translations[code]?.status ?? 'draft';
      return <Chip key={code} size="small" color={status === 'published' ? 'success' : 'default'}
        label={code.toUpperCase() + ' · ' + publicationLabels[status]} />;
    })}
  </Stack>;
}

export function PublicationCheckbox({ item, selection, onSelection, name }: {
  item: VersionedItem; selection: Selection; onSelection: (selection: Selection) => void; name: string;
}) {
  return <Checkbox checked={!!selection[item.id]} slotProps={{ input: { 'aria-label': 'انتخاب ' + name } }}
    onChange={(_, checked) => {
      const next = { ...selection };
      if (checked) next[item.id] = { id: item.id, version: item.version };
      else delete next[item.id];
      onSelection(next);
    }} />;
}

export default function CatalogPublicationList({
  resource, languages, canPublish, filter, onFilter, selection, onSelection, reload,
}: {
  resource: CatalogResource; languages: AdminLanguage[]; canPublish: boolean;
  filter: LanguageFilter; onFilter: (filter: LanguageFilter) => void;
  selection: Selection; onSelection: (selection: Selection) => void; reload: () => Promise<void>;
}) {
  const [bulkLocale, setBulkLocale] = useState('');
  const [operation, setOperation] = useState<PublicationStatus | null>(null);
  const [pending, setPending] = useState(false);
  const [results, setResults] = useState<BulkResult[] | null>(null);
  const [error, setError] = useState('');
  const items = Object.values(selection);
  const selectedLanguage = languages.find(language => language.code === bulkLocale);
  const run = async () => {
    if (!selectedLanguage || !operation || pending) return;
    setPending(true);
    setError('');
    setResults(null);
    try {
      const response = await catalogAdminService.bulkPublication(resource, bulkLocale, operation, items);
      setResults(response.results);
      const failed = new Set(response.results.filter(result => !result.ok).map(result => result.id));
      onSelection(Object.fromEntries(items.filter(item => failed.has(item.id)).map(item => [item.id, item])));
      setOperation(null);
      await reload();
    } catch (error) {
      setError(catalogApiMessage(error));
    } finally {
      setPending(false);
    }
  };

  return <Stack spacing={1.5}>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
      <TextField size="small" select label="زبان فیلتر" value={filter.locale}
        sx={{ minWidth: 140 }} onChange={event => onFilter({ locale: event.target.value, status: event.target.value ? filter.status : '' })}>
        <MenuItem value="">همهٔ زبان‌ها</MenuItem>
        {languages.map(language => <MenuItem key={language.code} value={language.code}>{language.name}</MenuItem>)}
      </TextField>
      <TextField size="small" select label="وضعیت ترجمه" value={filter.status} disabled={!filter.locale}
        sx={{ minWidth: 145 }} onChange={event => onFilter({ ...filter, status: event.target.value as LanguageFilter['status'] })}>
        <MenuItem value="">همهٔ وضعیت‌ها</MenuItem>
        <MenuItem value="published">{publicationLabels.published}</MenuItem>
        <MenuItem value="draft">{publicationLabels.draft}</MenuItem>
        <MenuItem value="incomplete">ترجمه ناقص</MenuItem>
      </TextField>
    </Stack>
    {canPublish && !!items.length && <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} alignItems={{ sm: 'center' }}>
      <span>{items.length.toLocaleString('fa-IR')} ردیف انتخاب شده</span>
      <TextField size="small" select label="زبان عملیات گروهی" value={selectedLanguage?.code ?? ''}
        sx={{ minWidth: 155 }} disabled={pending} onChange={event => setBulkLocale(event.target.value)}>
        <MenuItem value="">انتخاب زبان</MenuItem>
        {languages.map(language => <MenuItem key={language.code} value={language.code}>{language.name}</MenuItem>)}
      </TextField>
      <Button disabled={!selectedLanguage || pending || items.length > 100} onClick={() => setOperation('published')}>انتشار گروهی</Button>
      <Button disabled={!selectedLanguage || pending || items.length > 100} onClick={() => setOperation('draft')}>لغو انتشار گروهی</Button>
      <Button disabled={pending} onClick={() => onSelection({})}>پاک‌کردن انتخاب</Button>
    </Stack>}
    {items.length > 100 && <Alert severity="warning">در هر عملیات حداکثر ۱۰۰ ردیف انتخاب کنید.</Alert>}
    {results && <Alert severity={results.some(result => !result.ok) ? 'warning' : 'success'}>
      {results.filter(result => result.ok).length.toLocaleString('fa-IR')} ردیف به‌روزرسانی شد.
      {results.some(result => !result.ok) && <ul>
        {results.filter(result => !result.ok).map(result => <li key={result.id}>
          ردیف {result.id} · {result.status === 409 ? 'نسخه تغییر کرده است' : result.status === 404 ? 'ردیف پیدا نشد' :
            Object.keys(result.errors ?? {}).map(key => translationFieldLabel(key.split('.').slice(2).join('.'))).join('، ') + ' لازم است'}
        </li>)}
      </ul>}
    </Alert>}
    <Dialog open={operation !== null} onClose={() => !pending && setOperation(null)} aria-labelledby={resource + '-bulk-title'}>
      <DialogTitle id={resource + '-bulk-title'}>تأیید عملیات گروهی</DialogTitle>
      <DialogContent>
        {operation === 'published' ? 'انتشار' : 'لغو انتشار'} {items.length.toLocaleString('fa-IR')} ردیف در زبان {selectedLanguage?.name}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={pending} onClick={() => { setOperation(null); setError(''); }}>انصراف</Button>
        <Button disabled={pending} onClick={run} variant="contained">{pending ? 'در حال انجام…' : 'تأیید'}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
