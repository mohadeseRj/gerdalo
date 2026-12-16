"use client";

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Box, Button, Chip, Paper, Pagination, Skeleton, Stack, Typography, useMediaQuery } from '@mui/material';
import Section from '@/components/website/ds/Section';
import CatalogListingHero from '@/components/website/ds/CatalogListingHero';
import { productService, type ProductPage } from '@/services/productService';
import { catalogFilterService, type PublicFilter } from '@/services/catalogFilterService';
import ProductCard from '@/components/website/products/ProductCard';
import { productGrid as grid } from '@/components/website/products/product-grid';
import { listingParams, SortField, type Filters } from '@/components/website/products/FilterFields';
import MobileProductFilters from '@/components/website/products/MobileProductFilters';
import ProductFilterAccordion, { ClearProductFiltersButton, hasFilterValue } from './ProductFilterAccordion';

export default function ProductsListing({ categoryId, initialSort = 'newest', deals = false }: {
  categoryId: string;
  initialSort?: 'newest' | 'discount';
  deals?: boolean;
}) {
  const locale = useLocale();
  const t = useTranslations('common.products');
  const hub = useTranslations('common.productsHub');
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const [form, setForm] = useState<Filters>(() => ({ values: { category_id: categoryId }, sort: initialSort }));
  const [filters, setFilters] = useState(form);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [filterRetry, setFilterRetry] = useState(0);
  const [definitions, setDefinitions] = useState<PublicFilter[]>();
  const [filterError, setFilterError] = useState(false);
  const [data, setData] = useState<ProductPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    catalogFilterService.public('products', locale, controller.signal)
      .then(fields => {
        if (!controller.signal.aborted) {
          setDefinitions(fields);
          setFilterError(false);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDefinitions([]);
          setFilterError(true);
        }
      });
    return () => controller.abort();
  }, [locale, filterRetry]);

  useEffect(() => {
    if (!definitions) return;
    const controller = new AbortController();
    setLoading(true);
    setError(false);
    const params = listingParams(filters, definitions);
    params.set('page', String(page));
    if (deals) {
      params.set('purchasable', '1');
      params.set('discounted', '1');
    }
    productService.list(params, controller.signal, locale)
      .then(products => { if (!controller.signal.aborted) setData(products); })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [definitions, filters, page, retry, locale, deals]);

  const apply = (next: Filters) => {
    setPage(1);
    setForm(next);
    setFilters(next);
  };
  const sort = (value: string) => {
    setPage(1);
    setForm(current => ({ ...current, sort: value }));
    setFilters(current => ({ ...current, sort: value }));
  };

  const fields = definitions ?? [];
  const legacyCategory = Boolean(filters.values.category_id) && !fields.some(field => field.key === 'category_id');
  const canClearFilters = Object.values(form.values).some(hasFilterValue) || Object.values(filters.values).some(hasFilterValue);

  return <Box sx={{ bgcolor: 'var(--paper-0)', pb: 6 }}>
    <CatalogListingHero breadcrumb={t('breadcrumb')} home={t('home')} current={t('breadcrumbProducts')}
      title={hub(deals ? 'deals' : 'latest')} subtitle={t('subtitle')} />
    <Section>
      <Box component="form" onSubmit={event => { event.preventDefault(); apply(form); }}>
        {filterError && <Alert severity="warning" sx={{ mb: 2 }}
          action={<Button onClick={() => setFilterRetry(value => value + 1)}>{t('retry')}</Button>}>{t('filterError')}</Alert>}
        <Box sx={{ display: 'grid', gridTemplateColumns: {
          xs: 'minmax(0, 1fr)', lg: fields.length ? 'clamp(240px, 24vw, 320px) minmax(0, 1fr)' : 'minmax(0, 1fr)',
        }, gap: 3, alignItems: 'start' }}>
          {fields.length > 0 && <Paper component="aside" variant="outlined" aria-label={t('filters')} sx={{
            display: { xs: 'none', lg: 'block' }, p: 3, borderRadius: 'var(--radius-sm)',
            bgcolor: 'background.paper', position: { lg: 'sticky' }, top: 100, minWidth: 0,
          }}>
            <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1, mb: 2, minHeight: 40 }}>
              <Typography component="h2" variant="h6" fontWeight={800}>{t('filters')}</Typography>
              <ClearProductFiltersButton disabled={!canClearFilters} onClick={() => apply({ ...filters, values: {} })} />
            </Stack>
            <Box>
              {fields.map(field => <ProductFilterAccordion key={field.key} field={field} values={form.values}
                defaultExpanded={hasFilterValue(filters.values[field.key])} reducedMotion={reducedMotion}
                onChange={values => setForm(current => ({ ...current, values }))} />)}
            </Box>
            <Button type="submit" fullWidth variant="contained" sx={{ mt: 2.5, minHeight: 44 }}>{t('apply')}</Button>
          </Paper>}
          <Box sx={{ minWidth: 0 }}>
            <MobileProductFilters value={filters} definitions={fields} total={loading || error ? undefined : data?.total} onApply={apply} />
            {definitions && legacyCategory && <Chip sx={{ mb: 2 }} label={t('category')}
              onDelete={() => apply({ ...filters, values: { ...filters.values, category_id: '' } })} />}
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5, flexWrap: 'wrap' }}>
              <Typography role="status" aria-live="polite" aria-atomic="true" fontWeight={700}>
                {loading ? t('loading') : !error && data ? t('count', { count: data.total }) : ''}
              </Typography>
              <Box sx={{ display: { xs: 'none', lg: 'block' } }}><SortField value={filters.sort} onChange={sort} /></Box>
            </Stack>
            {error ? <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>
              : loading ? <Box sx={grid} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} variant="rounded" sx={{ height: { xs: 210, lg: 245 } }} />)}</Box>
              : !data?.data.length ? <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 'var(--radius-lg)' }}><Typography>{t('empty')}</Typography></Paper>
              : <><Box sx={grid} data-testid="product-grid">{data.data.map(product => <ProductCard key={product.id} product={product} />)}</Box>
                <Pagination sx={{ mt: 4, '& ul': { justifyContent: 'center' } }} count={data.last_page} page={page} onChange={(_, value) => setPage(value)}
                  aria-label={t('pagination')} getItemAriaLabel={(type, number) => type === 'page' ? t('page', { page: number ?? 1 }) : t(type === 'previous' ? 'previous' : 'next')} /></>}
          </Box>
        </Box>
      </Box>
    </Section>
  </Box>;
}
