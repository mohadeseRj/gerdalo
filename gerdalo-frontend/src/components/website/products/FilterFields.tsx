"use client";

import { useState, type ChangeEvent } from 'react';
import { Box, Button, ButtonBase, Checkbox, FormControl, FormControlLabel, FormGroup, FormLabel, IconButton, Stack, TextField, Tooltip, Typography } from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import styles from './ProductsListing.module.css';
import { swatchColor } from '@/lib/product-format';
import { filterParams, type FilterValues, type PublicFilter } from '@/services/catalogFilterService';

export type Filters = { values: FilterValues; sort: string };
export const sortOptions = ['newest', 'price_asc', 'price_desc', 'discount'] as const;

export function listingParams(filters: Filters, deals = false) {
  const { category_id: category, ...values } = filters.values;
  const params = filterParams(values);
  params.set('category_filters', '1');
  params.set('sort', filters.sort);
  if (typeof category === 'string' && category) params.set('category_id', category);
  if (deals) {
    params.set('purchasable', '1');
    params.set('discounted', '1');
  }
  return params;
}

export function changeCategory(current: FilterValues, next: FilterValues, definitions: PublicFilter[]) {
  if ((current.category_id || '') === (next.category_id || '')) return next;
  const scoped = new Set(definitions.filter(field => field.scope === 'category').map(field => field.key));
  return Object.fromEntries(Object.entries(next).filter(([key]) => !scoped.has(key)));
}

const swatchStyle = {
  display: 'block', width: 26, height: 26, borderRadius: '50%', border: '1px solid var(--ink-400)',
};

const swatchControlStyle = {
  width: 44, height: 44, p: 0,
  '&.Mui-checked [data-color-swatch], &[aria-pressed="true"] [data-color-swatch]': {
    outline: '2px solid var(--directory-accent)', outlineOffset: 3,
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
  const format = useFormatter();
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
        const label = option.count === undefined ? option.label : t('optionCount', { label: option.label, count: format.number(option.count) });
        const control = <Tooltip title={label} describeChild>
          <Checkbox disabled={option.count === 0 && !selected.includes(option.value)} checked={selected.includes(option.value)} value={option.value}
            name={onChange ? undefined : `filters[${field.key}][]`}
            slotProps={{ input: { 'aria-label': label } }}
            onChange={event => select(event.target.checked
              ? [...selected, option.value] : selected.filter(item => item !== option.value))}
            icon={swatch} checkedIcon={swatch} sx={swatchControlStyle} />
        </Tooltip>;
        return <Stack key={option.value} alignItems="center">
          {control}
          {option.count !== undefined && <Typography component="span" variant="caption" aria-hidden="true">
            {format.number(option.count)}
          </Typography>}
        </Stack>;
      })}
    </Box> : !field.scope && <Typography variant="body2" color="text.secondary">{t('emptyColorFilter')}</Typography>}
    {field.scope && selected.some(item => !field.options.some(option => option.value === item)) &&
      <Button size="small" sx={{ alignSelf: 'start' }} onClick={() => select([])}>{t('clearFilter')}</Button>}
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
  const format = useFormatter();
  return <Box sx={{ display: 'grid', gap: 3, minWidth: 0, gridTemplateColumns: 'minmax(0, 1fr)' }}>
    {definitions.map(field => {
      const selected = value[field.key] ?? '';
      const id = `${prefix}-${field.key === 'category_id' ? 'category' : field.key}`;
      const selectedOptions = Array.isArray(selected) ? selected : selected ? [selected] : [];
      const optionLabel = (option: PublicFilter['options'][number]) => option.count === undefined
        ? option.label
        : t('optionCount', { label: option.label, count: format.number(option.count) });
      if (field.control === 'swatches') {
        return <ColorFilter key={field.key} field={field} id={id} labelledBy={labelledBy} value={selectedOptions}
          onChange={onChange ? colors => onChange({ ...value, [field.key]: colors }) : undefined} />;
      }
      if (['select', 'checkboxes'].includes(field.control) && ['size', 'variant_size'].includes(field.source)) {
        return <Box key={field.key} className={styles.choices} role="group" aria-labelledby={labelledBy}>
          {field.options.map(option => {
            const checked = selectedOptions.includes(option.value);
            return <Tooltip key={option.value} title={optionLabel(option)}>
              <span>
                <ButtonBase type="button" className={styles.size} aria-pressed={checked} aria-label={optionLabel(option)}
                  disabled={!checked && option.count === 0}
                  onClick={() => {
                    const next = checked ? selectedOptions.filter(item => item !== option.value) : [...selectedOptions, option.value];
                    onChange?.({ ...value, [field.key]: field.control === 'select' ? (checked ? '' : option.value) : next });
                  }}>
                  {option.label}
                </ButtonBase>
              </span>
            </Tooltip>;
          })}
        </Box>;
      }
      if (field.control === 'checkboxes') {
        return <FormControl component="fieldset" key={field.key} aria-labelledby={labelledBy}>
          {!labelledBy && <FormLabel component="legend">{field.label}</FormLabel>}
          <FormGroup>
            {field.options.map(option => <FormControlLabel key={option.value} disabled={option.count === 0 && !selectedOptions.includes(option.value)} label={optionLabel(option)}
              control={<Checkbox checked={selectedOptions.includes(option.value)} onChange={event => onChange?.({
                ...value, [field.key]: event.target.checked
                  ? [...selectedOptions, option.value] : selectedOptions.filter(item => item !== option.value),
              })} />} />)}
          </FormGroup>
          {selectedOptions.some(item => !field.options.some(option => option.value === item)) &&
            <Button size="small" sx={{ alignSelf: 'start' }} onClick={() => onChange?.({ ...value, [field.key]: [] })}>{t('clearFilter')}</Button>}
        </FormControl>;
      }
      const current = typeof selected === 'string' ? selected : '';
      if (field.control === 'range') {
        const [min = '', max = ''] = current.split(':');
        const change = (low: string, high: string) => onChange?.({ ...value, [field.key]: low || high ? `${low}:${high}` : '' });
        return <Stack key={field.key} spacing={1}>
          {(field.range || current) && <Stack direction="row" gap={1}>
            {[['minimum', min, field.range?.min], ['maximum', max, field.range?.max]].map(([key, bound, placeholder], index) =>
              <TextField key={key} fullWidth size="small" value={bound} label={t(key as 'minimum' | 'maximum')}
                placeholder={placeholder ? format.number(Number(placeholder), { maximumFractionDigits: 6 }) : undefined}
                slotProps={{ htmlInput: { inputMode: 'decimal', maxLength: 24 } }}
                onChange={event => index === 0 ? change(event.target.value, max) : change(min, event.target.value)} />)}
          </Stack>}
          {field.unit && <Typography variant="caption">{field.unit}</Typography>}
          {current && <Button size="small" sx={{ alignSelf: 'start' }} onClick={() => change('', '')}>{t('clearFilter')}</Button>}
        </Stack>;
      }
      if (field.control === 'select' && field.source === 'category_id') {
        return <FormGroup key={field.key} role="group" aria-labelledby={labelledBy}>
          {field.options.map(option => <FormControlLabel key={option.value} label={optionLabel(option)}
            disabled={option.count === 0 && current !== option.value}
            control={<Checkbox checked={current === option.value}
              onChange={event => onChange?.({ ...value, [field.key]: event.target.checked ? option.value : '' })} />} />)}
          {current && !field.options.some(option => option.value === current) &&
            <Button size="small" onClick={() => onChange?.({ ...value, [field.key]: '' })}>{t('clearFilter')}</Button>}
        </FormGroup>;
      }
      const label = labelledBy ? undefined : field.label;
      const state = onChange
        ? { value: current, onChange: (event: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
          onChange({ ...value, [field.key]: event.target.value }) }
        : { defaultValue: current, name: `filters[${field.key}]` };
      return field.control === 'select'
        ? <TextField key={field.key} fullWidth select id={id} label={label} {...state}
          slotProps={{ select: { native: true }, htmlInput: { 'aria-labelledby': labelledBy } }}
        >
          <option value="">{t('all')}</option>
          {current && !field.options.some(option => option.value === current) && <option hidden={!!field.scope} value={current}>{field.selected_label ?? current}</option>}
          {field.options.map(option => <option key={option.value} value={option.value}>{optionLabel(option)}</option>)}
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
