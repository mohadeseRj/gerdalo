"use client";

import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import { Alert, Box, Breadcrumbs, Button, Paper, Pagination, Skeleton, Stack, TextField, Typography } from '@mui/material';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { productService, type ProductPage, type Category } from '@/services/productService';
import ProductCard from '@/components/website/products/ProductCard';
import { FilterFields, SortField, initialFilters } from '@/components/website/products/FilterFields';
import MobileProductFilters from '@/components/website/products/MobileProductFilters';

const grid = { display: 'grid', gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', lg: 'repeat(3, minmax(0, 1fr))', xl: 'repeat(4, minmax(0, 1fr))' }, gap: { xs: 1.5, md: 2.5 } };
export default function ProductsPage() {
  const t = useTranslations('common.products');
  const [form, setForm] = useState(initialFilters);
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<ProductPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError(false);
    const params = new URLSearchParams({ page: String(page) });
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    Promise.all([productService.list(params, controller.signal), productService.categories(controller.signal)])
      .then(([products, options]) => { if (!controller.signal.aborted) { setData(products); setCategories(options); } })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, page, retry]);
  const apply = () => { setPage(1); setFilters({ ...form }); };
  const sort = (value: string) => { setPage(1); setForm(f => ({ ...f, sort: value })); setFilters(f => ({ ...f, sort: value })); };
  return <Box sx={{ bgcolor: 'var(--paper-0)', pb: 6 }}>
    <Box sx={{ background: 'radial-gradient(ellipse at top, var(--yellow-100), var(--paper-0))', py: { xs: 3, md: 6 } }}>
      <Section>
        <Breadcrumbs aria-label={t('breadcrumb')} sx={{ mb: 3 }}><Link href="/" prefetch={false}>{t('home')}</Link><Typography color="text.primary">{t('breadcrumbProducts')}</Typography></Breadcrumbs>
        <Typography component="h1" sx={{ fontSize: { xs: '2rem', md: '3rem' }, fontWeight: 800, mb: 1.5 }}>{t('title')}</Typography>
        <Typography color="text.secondary" sx={{ maxWidth: '60ch', fontSize: { xs: '1rem', md: '1.125rem' } }}>{t('subtitle')}</Typography>
      </Section>
    </Box>
    <Section>
      <Box component="form" onSubmit={e => { e.preventDefault(); apply(); }}>
        <Stack direction="row" spacing={1} sx={{ mb: 3, maxWidth: 560 }}>
          <TextField id="product-search" fullWidth size="small" label={t('search')} value={form.q}
            slotProps={{ htmlInput: { maxLength: 200 } }} onChange={e => setForm({ ...form, q: e.target.value })} />
          <Button type="submit" variant="outlined" sx={{ minHeight: 44 }}>{t('searchAction')}</Button>
        </Stack>
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: '240px minmax(0, 1fr)' }, gap: 3, alignItems: 'start' }}>
          <Paper component="aside" aria-label={t('filters')} sx={{ display: { xs: 'none', lg: 'block' }, p: 3, borderRadius: 'var(--radius-lg)', border: '1px solid var(--line)',
            boxShadow: 'var(--shadow-card)', bgcolor: 'var(--paper-0)', position: { lg: 'sticky' }, top: 100, minWidth: 0 }}>
            <Typography component="h2" variant="h6" sx={{ mb: 3, fontWeight: 800 }}>{t('filters')}</Typography>
            <FilterFields value={form} categories={categories} onChange={setForm} />
            <Button type="submit" fullWidth variant="contained" sx={{ mt: 3, minHeight: 44 }}>{t('apply')}</Button>
          </Paper>
          <Box sx={{ minWidth: 0 }}>
            <MobileProductFilters value={filters} categories={categories} total={loading || error ? undefined : data?.total}
              onApply={next => {
                setForm(current => ({ ...next, q: current.q }));
                setFilters(next);
                setPage(1);
              }} />
            <Stack direction="row" sx={{ justifyContent: 'space-between', alignItems: 'center', gap: 2, mb: 2.5, flexWrap: 'wrap' }}>
              <Typography role="status" aria-live="polite" aria-atomic="true" fontWeight={700}>
                {loading ? t('loading') : !error && data ? t('count', { count: data.total }) : ''}
              </Typography>
              <Box sx={{ display: { xs: 'none', lg: 'block' } }}><SortField value={filters.sort} onChange={sort} /></Box>
            </Stack>
            {error ? <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>
              : loading ? <Box sx={grid} aria-hidden="true">{Array.from({ length: 8 }, (_, i) => <Skeleton key={i} variant="rounded" height={320} />)}</Box>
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
