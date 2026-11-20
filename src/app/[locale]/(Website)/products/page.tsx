"use client";

import { useEffect, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { Alert, Box, Button, Card, CardContent, Chip, MenuItem, Pagination, Skeleton, Stack, TextField, Typography } from '@mui/material';
import Section from '@/components/website/ds/Section';
import { productService, type ProductPage, type Category } from '@/services/productService';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';

export default function ProductsPage() {
  const t = useTranslations('common.products');
  const locale = useLocale();
  const [form, setForm] = useState({ q: '', category_id: '', type: '', sort: 'newest' });
  const [filters, setFilters] = useState(form);
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<ProductPage | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [brokenImages, setBrokenImages] = useState<number[]>([]);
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
  const price = (value: number) => `${formatProductPrice(value, locale)} ${t('toman')}`;
  return <Section sx={{ py: { xs: 3, md: 6 } }}>
    <Typography component="h1" variant="h3" sx={{ mb: 3 }}>{t('title')}</Typography>
    <Box component="form" onSubmit={event => { event.preventDefault(); setPage(1); setFilters({ ...form }); }}
      sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', lg: '2fr 1fr 1fr 1fr auto' }, gap: 2, mb: 4 }}>
      <TextField id="product-search" label={t('search')} value={form.q} inputProps={{ maxLength: 200 }} onChange={e => setForm({ ...form, q: e.target.value })} />
      <TextField id="product-category" select label={t('category')} value={form.category_id} onChange={e => setForm({ ...form, category_id: e.target.value })}>
        <MenuItem value="">{t('all')}</MenuItem>{categories.map(c => <MenuItem key={c.id} value={String(c.id)}>{c.name}</MenuItem>)}
      </TextField>
      <TextField id="product-type" label={t('type')} helperText={t('typeHint')} value={form.type} inputProps={{ maxLength: 100 }} onChange={e => setForm({ ...form, type: e.target.value })} />
      <TextField id="product-sort" select label={t('sort')} value={form.sort} onChange={e => setForm({ ...form, sort: e.target.value })}>
        {['newest', 'price_asc', 'price_desc', 'discount'].map(s => <MenuItem key={s} value={s}>{t(s)}</MenuItem>)}
      </TextField>
      <Button type="submit" variant="contained">{t('apply')}</Button>
    </Box>
    <Box aria-live="polite" role="status" sx={{ mb: 2 }}>{loading ? t('loading') : !error && data ? t('count', { count: data.total }) : ''}</Box>
    {error ? <Alert severity="error" action={<Button color="inherit" onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>
      : loading ? <Box aria-hidden="true" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)' }, gap: 3 }}>{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} variant="rounded" height={320} />)}</Box>
      : !data?.data.length ? <Typography role="status">{t('empty')}</Typography>
      : <><Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(3, 1fr)', lg: 'repeat(4, 1fr)' }, gap: 3 }}>
        {data.data.map(product => {
          const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
          return <Card component="article" key={product.id} sx={{ borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)' }}>
            {image && !brokenImages.includes(product.id) ? <Box component="img" src={image} alt={product.name} loading="lazy" onError={() => setBrokenImages(ids => [...ids, product.id])} sx={{ width: '100%', aspectRatio: '1', objectFit: 'cover', display: 'block' }} />
              : <Box sx={{ aspectRatio: '1', display: 'grid', placeItems: 'center', bgcolor: 'action.hover' }}>{t('noImage')}</Box>}
            <CardContent><Typography variant="body2" color="text.secondary">{product.category_name}</Typography>
              <Typography component="h2" variant="h6" sx={{ overflowWrap: 'anywhere', mb: 2 }}>{product.name}</Typography>
              <Stack spacing={1} alignItems="flex-start">
                {product.has_discount && product.original_price !== null && <><Typography component="del" aria-label={`${t('original')}: ${price(product.original_price)}`} color="text.secondary">{price(product.original_price)}</Typography><Chip size="small" label={t('discountLabel', { percent: formatProductPrice(product.discount_percent, locale) })} /></>}
                <Typography fontWeight={700}>{product.final_price === null ? t('unpriced') : price(product.final_price)}</Typography>
              </Stack>
            </CardContent>
          </Card>;
        })}
      </Box><Pagination sx={{ mt: 4, '& ul': { justifyContent: 'center' } }} count={data.last_page} page={page} onChange={(_, value) => setPage(value)}
        aria-label={t('pagination')} getItemAriaLabel={(type, number) => type === 'page' ? t('page', { page: number ?? 1 }) : t(type === 'previous' ? 'previous' : 'next')} /></>}
  </Section>;
}
