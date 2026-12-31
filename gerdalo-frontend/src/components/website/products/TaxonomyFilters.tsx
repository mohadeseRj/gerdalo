"use client";

import { useState } from 'react';
import { Box, Button } from '@mui/material';
import { useTranslations } from 'next-intl';
import { filterParams, type FilterValues, type PublicFilter } from '@/services/catalogFilterService';
import { FilterFields } from './FilterFields';
import { FilterDrawer, FilterGroup, FilterPanel } from './FilterPanel';
import styles from './ProductsListing.module.css';

export default function TaxonomyFilters({ definitions, values, clearHref, sort, category }: {
  definitions: PublicFilter[];
  values: FilterValues;
  clearHref: string;
  sort?: string;
  category?: string;
}) {
  const t = useTranslations('common.products');
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(values);
  const count = filterParams(values).size;
  const clear = () => { window.location.assign(clearHref); };

  function fields(selected: FilterValues, prefix: string) {
    return <Box component="form" id={prefix} method="get" aria-label={t('filters')} className={styles.filters}>
      {sort && <input type="hidden" name="sort" value={sort} />}
      {category && <input type="hidden" name="category" value={category} />}
      {[...filterParams(selected)].map(([key, value], index) =>
        <input key={index} type="hidden" name={key} value={value} />)}
      {definitions.map(field => {
        const active = !!selected[field.key]?.length;
        const headingId = prefix + "-heading-" + field.key;
        return <FilterGroup key={field.key} headingId={headingId} title={field.label} active={active}
          expanded={active || ['category_id', 'color', 'size', 'variant_color', 'variant_size'].includes(field.source)}>
          <FilterFields value={selected} definitions={[field]} prefix={prefix} labelledBy={headingId} onChange={setDraft} />
        </FilterGroup>;
      })}
    </Box>;
  }

  return <>
    <FilterPanel active={count > 0 || !!category || filterParams(draft).size > 0}
      onClear={clear}>
      {fields(open ? values : draft, 'taxonomy-desktop')}
      <Button type="submit" form="taxonomy-desktop" fullWidth variant="contained">{t('apply')}</Button>
    </FilterPanel>
    <Box sx={{ display: { lg: 'none' } }}>
      <FilterDrawer count={count} open={open} onOpen={() => { setDraft(values); setOpen(true); }}
        onClose={() => { setDraft(values); setOpen(false); }} onClear={() => setDraft({})}
        action={<Button type="submit" form="taxonomy-mobile" fullWidth variant="contained">{t('apply')}</Button>}>
        {open && fields(draft, 'taxonomy-mobile')}
      </FilterDrawer>
    </Box>
  </>;
}
