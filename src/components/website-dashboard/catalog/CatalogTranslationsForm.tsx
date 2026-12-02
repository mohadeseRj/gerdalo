'use client';

import { useId, useState } from 'react';
import { Alert, Box, Button, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import RichTextEditor from '@/components/common/RichTextEditor';
import type { AdminLanguage } from '@/services/catalogAdminService';
import {
  copyPersian, fromDateInput, localDateInput, missingFields, setPublication, translationEdits,
  type CatalogTranslation, type Completeness, type Translations,
} from '@/lib/catalog-publication-form';

export const publicationLabels = { published: 'منتشرشده', draft: 'پیش‌نویس' } as const;

export function translationFieldLabel(field: string): string {
  const fields: Record<string, string> = {
    name: 'نام', slug: 'نامک', title: 'عنوان', description: 'توضیحات',
    print_description: 'راهنمای چاپ', color: 'رنگ', size: 'سایز', model: 'مدل',
    published_at: 'تاریخ انتشار', status: 'وضعیت',
  };
  if (field.startsWith('variants.')) {
    const [, id, key] = field.split('.');
    return 'تنوع شماره ' + id + '، ' + (fields[key] ?? key);
  }
  return fields[field] ?? field;
}

type Props = {
  type: 'product' | 'category';
  languages: AdminLanguage[];
  translations: Translations;
  completeness: Completeness;
  active: string;
  onTab: (locale: string) => void;
  onChange: (translations: Translations, locale?: string, patch?: CatalogTranslation) => void;
  errors: Record<string, string>;
  canPublish: boolean;
  disabled: boolean;
};

export default function CatalogTranslationsForm({
  type, languages, translations, completeness, active, onTab, onChange, errors, canPublish, disabled,
}: Props) {
  const id = useId();
  const [copyNotice, setCopyNotice] = useState('');
  const codes = languages.map(language => language.code);
  const fields = type === 'product'
    ? (['name', 'title', 'slug', 'description'] as const)
    : (['name', 'slug', 'description', 'print_description'] as const);
  const update = (code: string, patch: CatalogTranslation) => {
    onChange({ ...translations, [code]: translationEdits(translations[code] ?? {}, patch) }, code, patch);
  };
  const errorFor = (code: string, field: string) => errors['translations.' + code + '.' + field];

  if (!languages.length) return <Alert severity="warning">زبانی برای ویرایش محتوا فعال نیست.</Alert>;

  return (
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 3fr) minmax(250px, 2fr)' }, gap: 2 }}>
      <Box sx={{ minWidth: 0 }}>
        <Tabs value={codes.includes(active) ? active : codes[0]} onChange={(_, code) => onTab(code)}
          aria-label="زبان‌های ترجمه" variant="scrollable" selectionFollowsFocus>
          {languages.map(({ code, name }) => {
            const invalid = Object.keys(errors).some(key => key.startsWith('translations.' + code + '.'));
            return <Tab key={code} value={code} id={id + '-tab-' + code} aria-controls={id + '-panel-' + code}
              label={name + (invalid ? ' · دارای خطا' : '')} />;
          })}
        </Tabs>
        {languages.map(({ code, direction }) => {
          const translation = translations[code] ?? {};
          const visible = code === (codes.includes(active) ? active : codes[0]);
          return (
            <Box key={code} role="tabpanel" hidden={!visible} id={id + '-panel-' + code}
              aria-labelledby={id + '-tab-' + code} lang={code} dir={direction} sx={{ pt: 2 }}>
              <Stack spacing={2}>
                {code !== 'fa' && codes.includes('fa') && (
                  <Box><Button size="small" disabled={disabled || !translations.fa?.name?.trim()} onClick={() => {
                    onChange({ ...translations, [code]: copyPersian(translations.fa ?? {}, translation) }, code);
                    setCopyNotice('متن فارسی در این تب کپی شد.');
                  }}>کپی از فارسی</Button></Box>
                )}
                {fields.map(field => {
                  const inputId = id + '-' + code + '-' + field;
                  const error = errorFor(code, field);
                  const label = translationFieldLabel(field);
                  if (field === 'description' && type === 'product') {
                    return (
                      <Box key={field}>
                        <Typography id={inputId + '-label'}>{label}</Typography>
                        {visible && <RichTextEditor value={translation.description ?? ''} disabled={disabled}
                          minHeight={155} onChange={value => update(code, { description: value })}
                          labelledBy={inputId + '-label'} describedBy={error ? inputId + '-error' : undefined} />}
                        {error && <Typography id={inputId + '-error'} color="error" variant="caption">{error}</Typography>}
                      </Box>
                    );
                  }
                  return <TextField key={field} id={inputId} label={label} value={translation[field] ?? ''}
                    onChange={event => update(code, { [field]: event.target.value })} disabled={disabled}
                    multiline={field.endsWith('description')} minRows={field.endsWith('description') ? 3 : undefined}
                    error={!!error} helperText={error} />;
                })}
              </Stack>
            </Box>
          );
        })}
        <Typography role="status" variant="caption">{copyNotice}</Typography>
      </Box>
      <Paper variant="outlined" sx={{ p: 2, alignSelf: 'start' }}>
        <Stack spacing={2}>
          <Typography variant="h6">وضعیت زبان‌ها</Typography>
          {languages.map(({ code, name }) => {
            const translation = translations[code] ?? {};
            const missing = missingFields(translation, completeness[code]);
            const error = errorFor(code, 'published_at');
            return (
              <Stack component="fieldset" key={code} spacing={1.5} sx={{ m: 0, border: 0, p: 0, minWidth: 0 }}>
                <Typography component="legend" variant="subtitle2">{name}</Typography>
                <TextField select size="small" id={id + '-status-' + code} label={'وضعیت ' + name}
                  error={!!errorFor(code, 'status')} helperText={errorFor(code, 'status')}
                  value={translation.status ?? 'draft'} disabled={disabled || !canPublish}
                  onChange={event => update(code, { status: event.target.value === 'published' ? 'published' : 'draft' })}>
                  <MenuItem value="draft">{publicationLabels.draft}</MenuItem>
                  <MenuItem value="published">{publicationLabels.published}</MenuItem>
                </TextField>
                <TextField id={id + '-date-' + code} size="small" type="datetime-local" label="تاریخ انتشار (اختیاری)"
                  value={localDateInput(translation.published_at)} disabled={disabled || !canPublish}
                  onChange={event => update(code, { published_at: fromDateInput(event.target.value) })}
                  slotProps={{ inputLabel: { shrink: true }, htmlInput: { dir: 'ltr' } }} error={!!error} helperText={error} />
                <Typography variant="body2">{missing.length ? 'ترجمه ناقص' : 'ترجمه کامل'}</Typography>
                {!!missing.length && <Box component="ul" sx={{ m: 0, ps: 3 }}>
                  {missing.map(field => <li key={field}>{translationFieldLabel(field)}</li>)}
                </Box>}
                {Object.entries(errors).filter(([field]) => field.startsWith('translations.' + code + '.variants.')).map(([field, message]) =>
                  <Typography key={field} color="error" variant="caption">
                    {translationFieldLabel(field.slice(('translations.' + code + '.').length))} · {message}
                  </Typography>)}
              </Stack>
            );
          })}
          {canPublish && <Stack spacing={0.75} alignItems="start">
            <Button disabled={disabled} onClick={() => onChange(setPublication(translations, codes, 'all', active))}>انتشار در همهٔ زبان‌ها</Button>
            {codes.includes('fa') && <Button disabled={disabled} onClick={() => onChange(setPublication(translations, codes, 'only', 'fa'))}>فقط فارسی</Button>}
            {codes.includes('en') && <Button disabled={disabled} onClick={() => onChange(setPublication(translations, codes, 'only', 'en'))}>فقط انگلیسی</Button>}
            <Button disabled={disabled} onClick={() => onChange(setPublication(translations, codes, 'unpublish', active))}>لغو انتشار در این زبان</Button>
          </Stack>}
        </Stack>
      </Paper>
    </Box>
  );
}
