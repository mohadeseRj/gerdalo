'use client';

import { useState } from 'react';
import { Alert, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField } from '@mui/material';
import { ApiError } from '@/lib/api-client';
import { type PublicationStatus, type Translations } from '@/lib/catalog-publication-form';
import {
  catalogAdminService, type AdminLanguage, type BulkResult, type CatalogResource, type VersionedItem,
} from '@/services/catalogAdminService';
import { publicationLabels, translationFieldLabel } from './CatalogTranslationsForm';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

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
    if (error.status === 403) return panelMessages.catalogPublicationList.message;
    if (error.status === 409) return panelMessages.catalogPublicationList.message2;
    if (error.status === 422) return panelMessages.catalogPublicationList.message3;
    if (error.status === 0) return panelMessages.catalogPublicationList.message4;
  }
  return panelMessages.catalogPublicationList.message5;
}

export function translationApiErrors(error: unknown): Record<string, string> {
  if (!(error instanceof ApiError) || !error.errors) return {};
  return Object.fromEntries(Object.entries(error.errors).map(([field, messages]) => {
    const message = messages[0] ?? '';
    if (message.includes('already been taken')) return [field, panelMessages.catalogPublicationList.message6];
    if (message.includes('required')) return [field, panelMessages.catalogPublicationList.message7];
    if (field === 'translations') return [field, panelMessages.catalogPublicationList.message8];
    return [field, panelMessages.catalogPublicationList.message9];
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
  const panelText = useTranslations("panel.catalogPublicationList");
  return <Checkbox checked={!!selection[item.id]} slotProps={{ input: { 'aria-label': panelText("arialabel") + name } }}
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
  const panelText = useTranslations("panel.catalogPublicationList");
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
      <TextField size="small" select label={panelText("label")} value={filter.locale}
        sx={{ minWidth: 140 }} onChange={event => onFilter({ locale: event.target.value, status: event.target.value ? filter.status : '' })}>
        <MenuItem value="">{panelText("menuItem")}</MenuItem>
        {languages.map(language => <MenuItem key={language.code} value={language.code}>{language.name}</MenuItem>)}
      </TextField>
      <TextField size="small" select label={panelText("label2")} value={filter.status} disabled={!filter.locale}
        sx={{ minWidth: 145 }} onChange={event => onFilter({ ...filter, status: event.target.value as LanguageFilter['status'] })}>
        <MenuItem value="">{panelText("menuItem2")}</MenuItem>
        <MenuItem value="published">{publicationLabels.published}</MenuItem>
        <MenuItem value="draft">{publicationLabels.draft}</MenuItem>
        <MenuItem value="incomplete">{panelText("menuItem3")}</MenuItem>
      </TextField>
    </Stack>
    {canPublish && !!items.length && <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} alignItems={{ sm: 'center' }}>
      <span>{items.length.toLocaleString('fa-IR')} {panelText("span")}</span>
      <TextField size="small" select label={panelText("label3")} value={selectedLanguage?.code ?? ''}
        sx={{ minWidth: 155 }} disabled={pending} onChange={event => setBulkLocale(event.target.value)}>
        <MenuItem value="">{panelText("menuItem4")}</MenuItem>
        {languages.map(language => <MenuItem key={language.code} value={language.code}>{language.name}</MenuItem>)}
      </TextField>
      <Button disabled={!selectedLanguage || pending || items.length > 100} onClick={() => setOperation('published')}>{panelText("button")}</Button>
      <Button disabled={!selectedLanguage || pending || items.length > 100} onClick={() => setOperation('draft')}>{panelText("button2")}</Button>
      <Button disabled={pending} onClick={() => onSelection({})}>{panelText("button3")}</Button>
    </Stack>}
    {items.length > 100 && <Alert severity="warning">{panelText("alert")}</Alert>}
    {results && <Alert severity={results.some(result => !result.ok) ? 'warning' : 'success'}>
      {results.filter(result => result.ok).length.toLocaleString('fa-IR')} {panelText("alert2")}
      {results.some(result => !result.ok) && <ul>
        {results.filter(result => !result.ok).map(result => <li key={result.id}>

         {panelText("li")} {result.id} · {result.status === 409 ? panelText("li2") : result.status === 404 ? panelText("li3") :
            Object.keys(result.errors ?? {}).map(key => translationFieldLabel(key.split('.').slice(2).join('.'))).join('، ') + panelText("li4")}
        </li>)}
      </ul>}
    </Alert>}
    <Dialog open={operation !== null} onClose={() => !pending && setOperation(null)} aria-labelledby={resource + '-bulk-title'}>
      <DialogTitle id={resource + '-bulk-title'}>{panelText("dialogTitle")}</DialogTitle>
      <DialogContent>
        {operation === 'published' ? panelText("dialogContent") : panelText("dialogContent2")} {items.length.toLocaleString('fa-IR')} {panelText("dialogContent3")} {selectedLanguage?.name}
        {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button disabled={pending} onClick={() => { setOperation(null); setError(''); }}>{panelText("cancel")}</Button>
        <Button disabled={pending} onClick={run} variant="contained">{pending ? panelText("button4") : panelText("approve")}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
