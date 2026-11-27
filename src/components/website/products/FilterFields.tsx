"use client";

import { Box, TextField } from '@mui/material';
import { useTranslations } from 'next-intl';
import type { Category } from '@/services/productService';

export type Filters = { q: string; category_id: string; type: string; sort: string };
export const initialFilters: Filters = { q: '', category_id: '', type: '', sort: 'newest' };
export const sortOptions = ['newest', 'price_asc', 'price_desc', 'discount'] as const;
export function FilterFields({ value, categories, onChange, only, prefix = 'desktop' }: {
  value: Filters; categories: Category[]; onChange: (value: Filters) => void;
  only?: 'category_id' | 'type'; prefix?: string;
}) {
  const t = useTranslations('common.products');
  return <Box sx={{ display: 'grid', gap: 3 }}>
    {(!only || only === 'category_id') && <TextField fullWidth select id={`${prefix}-category`} label={t('category')}
      value={value.category_id} onChange={e => onChange({ ...value, category_id: e.target.value })}
      slotProps={{ select: { native: true } }}>
      <option value="">{t('all')}</option>{categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </TextField>}
    {(!only || only === 'type') && <TextField fullWidth id={`${prefix}-type`} label={t('type')}
      value={value.type} helperText={t('typeHint')} slotProps={{ htmlInput: { maxLength: 100 } }}
      onChange={e => onChange({ ...value, type: e.target.value })} />}
  </Box>;
}
export function SortField({ value, onChange, id = 'product-sort' }: { value: string; onChange: (value: string) => void; id?: string }) {
  const t = useTranslations('common.products');
  return <TextField select id={id} label={t('sort')} value={value} onChange={e => onChange(e.target.value)}
    size="small" slotProps={{ select: { native: true } }} sx={{ minWidth: 180 }}>
    {sortOptions.map(s => <option key={s} value={s}>{t(s)}</option>)}
  </TextField>;
}
