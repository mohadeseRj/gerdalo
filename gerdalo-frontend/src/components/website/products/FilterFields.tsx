"use client";

import { useState, type ChangeEvent } from 'react';
import { Box, Checkbox, FormControl, FormLabel, IconButton, TextField, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { swatchColor } from '@/lib/product-format';
import { filterParams, type FilterValues, type PublicFilter } from '@/services/catalogFilterService';

export type Filters = { values: FilterValues; sort: string };
export const sortOptions = ['newest', 'price_asc', 'price_desc', 'discount'] as const;

export function listingParams(filters: Filters, definitions: PublicFilter[]) {
  const values = Object.fromEntries(definitions.map(({ key }) => [key, filters.values[key] ?? '']));
  const params = filterParams(values);
  params.set('sort', filters.sort);
  const categoryId = filters.values.category_id;
  if (typeof categoryId === 'string' && categoryId && !definitions.some(filter => filter.key === 'category_id')) {
    params.set('category_id', categoryId);
  }
  return params;
}

const swatchStyle = {
  display: 'block', width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--ink-400)',
};

const swatchControlStyle = {
  width: 44, height: 44, p: 0,
  '&.Mui-checked [data-color-swatch], &[aria-pressed="true"] [data-color-swatch]': {
    outline: '2px solid var(--ink-900)', outlineOffset: 3,
  },
  '&.Mui-focusVisible': { outline: '2px dashed var(--ink-900)', outlineOffset: -1 },
};

function ColorFilter({ field, id, labelledBy, value, onChange }: {
  field: PublicFilter;
  id: string;
  labelledBy?: string;
  value: string[];
  onChange?: (value: string[]) => void;
}) {
  const t = useTranslations('common.products');
  const [submitted, setSubmitted] = useState(value);
  const selected = onChange ? value : submitted;
  const select = onChange ?? setSubmitted;
  const labelId = labelledBy ?? `${id}-label`;

  return <FormControl component="fieldset" aria-labelledby={labelledBy} sx={{ minWidth: 0, gap: 1 }}>
    {!labelledBy && <FormLabel component="legend" id={labelId}>{field.label}</FormLabel>}
    {field.options.length ? <Box role="group" id={id} aria-labelledby={labelId}
      sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.25 }}>
      <Tooltip title={t('allColors')} describeChild>
        <IconButton type="button" aria-label={t('allColors')} aria-pressed={selected.length === 0}
          onClick={() => select([])} sx={swatchControlStyle}>
          <Box component="span" aria-hidden="true" data-color-swatch sx={{
            ...swatchStyle, backgroundImage: 'conic-gradient(#dc2626, #facc15, #16a34a, #2563eb, #9333ea, #dc2626)',
          }} />
        </IconButton>
      </Tooltip>
      {field.options.map(option => {
        const color = swatchColor(option.label, option.swatch ?? option.value);
        const swatch = <Box component="span" aria-hidden="true" data-color-swatch style={{ backgroundColor: color }} sx={{
          ...swatchStyle, borderStyle: color ? 'solid' : 'dashed',
        }} />;
        return <Tooltip key={option.value} title={option.label} describeChild>
          <Checkbox checked={selected.includes(option.value)} value={option.value}
            name={onChange ? undefined : `filters[${field.key}][]`}
            slotProps={{ input: { 'aria-label': option.label } }}
            onChange={event => select(event.target.checked
              ? [...selected, option.value] : selected.filter(item => item !== option.value))}
            icon={swatch} checkedIcon={swatch} sx={swatchControlStyle} />
        </Tooltip>;
      })}
    </Box> : <Typography variant="body2" color="text.secondary">{t('emptyColorFilter')}</Typography>}
  </FormControl>;
}

export function FilterFields({ value, definitions, onChange, prefix = 'desktop', labelledBy }: {
  value: FilterValues;
  definitions: PublicFilter[];
  onChange?: (value: FilterValues) => void;
  prefix?: string;
  labelledBy?: string;
}) {
  const t = useTranslations('common.products');
  return <Box sx={{ display: 'grid', gap: 3, gridTemplateColumns: prefix === 'taxonomy' ? { sm: 'repeat(2, minmax(0, 1fr))' } : undefined }}>
    {definitions.map(field => {
      const selected = value[field.key] ?? '';
      const id = `${prefix}-${field.key === 'category_id' ? 'category' : field.key}`;
      if (field.control === 'swatches') {
        return <ColorFilter key={field.key} field={field} id={id} labelledBy={labelledBy} value={Array.isArray(selected) ? selected : selected ? [selected] : []}
          onChange={onChange ? colors => onChange({ ...value, [field.key]: colors }) : undefined} />;
      }
      const current = typeof selected === 'string' ? selected : '';
      const label = labelledBy ? undefined : field.label;
      const state = onChange
        ? { value: current, onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
          onChange({ ...value, [field.key]: event.target.value }) }
        : { defaultValue: current, name: `filters[${field.key}]` };
      return field.control === 'select'
        ? <TextField key={field.key} fullWidth select id={id} label={label} {...state}
          slotProps={{ select: { native: true }, htmlInput: { 'aria-labelledby': labelledBy } }}
          sx={field.source === 'category_id' ? {
            '& select:has(option[value=""]:checked)': { color: 'transparent' },
            '& select option': { color: 'text.primary' },
          } : undefined}>
          <option value="">{t('all')}</option>
          {current && !field.options.some(option => option.value === current) && <option value={current}>{current}</option>}
          {field.options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </TextField>
        : <TextField key={field.key} fullWidth id={id} label={label} {...state}
          helperText={field.source === 'type' ? t('typeHint') : undefined}
          slotProps={{ htmlInput: { maxLength: field.source === 'type' ? 100 : 255, 'aria-labelledby': labelledBy } }} />;
    })}
  </Box>;
}

export function SortField({ value, onChange, id = 'product-sort' }: { value: string; onChange: (value: string) => void; id?: string }) {
  const t = useTranslations('common.products');
  return <TextField select id={id} label={t('sort')} value={value} onChange={e => onChange(e.target.value)}
    size="small" slotProps={{ select: { native: true } }} sx={{ minWidth: 180 }}>
    {sortOptions.map(s => <option key={s} value={s}>{t(s)}</option>)}
  </TextField>;
}
