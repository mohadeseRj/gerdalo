'use client';

import { useEffect, useState, useTransition } from 'react';
import { Box, LinearProgress, MenuItem, Stack, TextField } from '@mui/material';
import { useTranslations } from 'next-intl';
import styles from '../products/ProductsListing.module.css';
import { useRouter } from '@/i18n/routing';

/** Sort, and the category filter when there is more than one; both live in the address (F-447, F-449). */
export default function CollectionToolbar({ path, query, sorts, categories }: {
  path: string; query: string; sorts: readonly string[]; categories: { value: number; label: string }[];
}) {
  const t = useTranslations('taxonomy');
  const router = useRouter();
  const [pending, start] = useTransition();
  // The fields are drawn after hydration: the server paints the light theme, and this part of the page
  // hydrates late, when a saved dark theme is already on, which React reports as a mismatch.
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const params = new URLSearchParams(query);

  function choose(key: string, value: string) {
    const next = new URLSearchParams(query);
    if (value) next.set(key, value);
    else next.delete(key);
    next.delete('page');
    start(() => router.push(path + (next.size ? `?${next}` : ''), { scroll: false }));
  }

  const field = { select: true, size: 'small', variant: 'standard', sx: { minWidth: 0, flex: { xs: 1, sm: '0 0 220px' } },
    slotProps: { input: { disableUnderline: true }, inputLabel: { shrink: true }, select: { displayEmpty: true } } } as const;
  return <Box sx={{
    position: 'sticky', top: { xs: 56, md: 72 }, zIndex: 3, bgcolor: 'var(--paper-0)', py: 1.5, borderBottom: '1px solid var(--line)',
    transition: 'top 0.22s ease', 'html[data-header-hidden] &': { top: 0 },
  }}>
    {!ready ? <Box sx={{ height: 40 }} /> : <Stack direction="row" gap={1.5} useFlexGap className={styles.page + " " + styles.controls}>
      {categories.length > 0 && <TextField {...field} id="collection-category" label={<span className={params.has('category') ? styles.activeFilter : undefined}>{t('filter')}</span>} value={params.get('category') ?? ''}
        onChange={event => choose('category', event.target.value)}>
        <MenuItem value="">{t('allCategories')}</MenuItem>
        {categories.map(category => <MenuItem key={category.value} value={String(category.value)}>{category.label}</MenuItem>)}
      </TextField>}
      <TextField {...field} id="collection-sort" label={t('sort')} value={params.get('sort') ?? ''}
        onChange={event => choose('sort', event.target.value)}>
        <MenuItem value="">{t('sorts.default')}</MenuItem>
        {sorts.map(sort => <MenuItem key={sort} value={sort}>{t(`sorts.${sort}`)}</MenuItem>)}
      </TextField>
    </Stack>}
    {pending && <LinearProgress aria-label={t('loading')} sx={{ position: 'absolute', insetInline: 0, bottom: 0 }} />}
  </Box>;
}
