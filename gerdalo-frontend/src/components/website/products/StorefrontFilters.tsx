"use client";

import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Box, Checkbox, FormControlLabel, Stack, Switch, TextField, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { useFormatter, useTranslations } from 'next-intl';
import { digits, filters } from '@/lib/storefront';
import type { ListingOption, ListingPage } from '@/services/productService';

export type FilterProps = {
  mobile?: boolean;
  query: URLSearchParams;
  data?: ListingPage;
  change: (query: URLSearchParams) => void;
};

export function clearFilters(query: URLSearchParams) {
  const next = new URLSearchParams(query);
  filters.forEach(key => next.delete(key));
  return next;
}

export function updateFilter(query: URLSearchParams, key: string, value: string) {
  const next = new URLSearchParams(query);
  const values = next.get(key)?.split(',') ?? [];
  const updated = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
  if (updated.length) next.set(key, updated.join(','));
  else next.delete(key);
  return next;
}

function PriceRange({ query, change, mobile }: FilterProps) {
  const t = useTranslations('common.products');
  const [min, setMin] = useState(query.get('min_price') ?? '');
  const [max, setMax] = useState(query.get('max_price') ?? '');
  const invalid = [min, max].some(value => !/^\d{0,16}$/.test(digits(value))) ||
    Boolean(max && +digits(min) > +digits(max));
  function apply() {
    if (invalid) return;
    const next = new URLSearchParams(query);
    for (const [key, value] of [['min_price', min], ['max_price', max]]) {
      if (digits(value)) next.set(key, digits(value));
      else next.delete(key);
    }
    if (next.toString() !== query.toString()) change(next);
  }
  return <Box sx={{ py: 2 }}>
    <Typography fontWeight={700} sx={{ mb: 1 }}>{t('priceRange')}</Typography>
    <Stack direction="row" gap={1}>
      {([['from', min, setMin], ['to', max, setMax]] as const).map(([label, value, set]) =>
        <TextField id={(mobile ? 'mobile-' : '') + 'listing-price-' + label} key={label} size="small" label={t(label)} value={value} error={invalid}
          slotProps={{ htmlInput: { inputMode: 'numeric' } }} onChange={event => set(event.target.value)}
          onBlur={apply} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.querySelector('input')?.blur(); }} />)}
    </Stack>
    {invalid && <Typography color="error" variant="caption">{t('invalidPrice')}</Typography>}
  </Box>;
}

function Options({ field, options, query, change }: FilterProps & { field: string; options: ListingOption[] }) {
  const t = useTranslations('common.products');
  const format = useFormatter();
  const [term, setTerm] = useState('');
  const active = query.get(field)?.split(',') ?? [];
  const render = (option: ListingOption, ancestors: string[] = []) => {
    if (ancestors.includes(option.value)) return null;
    const checked = active.includes(option.value);
    const children = options.filter(item => item.parent === option.value);
    return <Box key={option.value}>
      <FormControlLabel disabled={!checked && !option.count}
        control={<Checkbox checked={checked} onChange={() => change(updateFilter(query, field, option.value))} />}
        label={<Stack direction="row" alignItems="center" gap={1}>
          {option.swatch && <Box sx={{ width: 18, height: 18, borderRadius: '50%', border: '1px solid var(--line)', bgcolor: option.swatch }} />}
          {t('optionCount', { label: option.label, count: format.number(option.count) })}
        </Stack>} />
      {children.length > 0 && <Box component="details" open={checked || children.some(child => active.includes(child.value))}
        sx={{ ps: 2 }}>
        <Typography component="summary" variant="body2" sx={{ cursor: 'pointer' }}>{t('subcategories')}</Typography>
        {children.map(child => render(child, [...ancestors, option.value]))}
      </Box>}
    </Box>;
  };
  return <Accordion disableGutters elevation={0} defaultExpanded={field === 'category' || active.length > 0}>
    <AccordionSummary expandIcon={<ExpandMore />}><Typography fontWeight={700}>{t(field)}</Typography></AccordionSummary>
    <AccordionDetails sx={{ maxHeight: 320, overflowY: 'auto' }}>
      {field === 'designer' && <TextField fullWidth size="small" label={t('designerSearch')} value={term}
        onChange={event => setTerm(event.target.value)} />}
      {options.filter(item => !item.parent && item.label.toLowerCase().includes(term.toLowerCase())).map(item => render(item))}
    </AccordionDetails>
  </Accordion>;
}

export default function StorefrontFilters(props: FilterProps) {
  const { query, data, change } = props;
  const t = useTranslations('common.products');
  const type = query.get('type') ?? 'ready';
  return <>
    {Object.entries(data?.options ?? {}).map(([key, options]) => options.length > 0 &&
      <Options key={key} field={key} options={options} {...props} />)}
    <PriceRange key={query.get('min_price') + ':' + query.get('max_price')} {...props} />
    {type !== 'design' && ['in_stock', ...(type === 'ready' ? ['discount'] : [])].map(key =>
      <Box key={key}><FormControlLabel control={<Switch checked={query.has(key)}
        onChange={() => change(updateFilter(query, key, '1'))} />} label={t(key === 'discount' ? 'onlyDiscount' : key)} /></Box>)}
  </>;
}
