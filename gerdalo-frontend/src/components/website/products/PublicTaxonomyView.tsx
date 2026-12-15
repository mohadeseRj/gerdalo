import { Suspense } from 'react';
import { Alert, Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import Section from '@/components/website/ds/Section';
import { productImageUrl } from '@/lib/product-format';
import { getPublicTaxonomy, getTaxonomyFilters, taxonomyMetadata, taxonomyPageHref, type CatalogTaxonomy } from '@/lib/catalog-taxonomy-server';
import { taxonomyPageNumber } from '@/lib/taxonomy-locale';
import { filterParams, filterValues, type FilterSection } from '@/services/catalogFilterService';
import { FilterFields } from './FilterFields';
import ProductCard from './ProductCard';
import { productGrid } from './product-grid';

type Props = {
  locale: string;
  path: string;
  page: string | string[] | undefined;
  query: Record<string, string | string[] | undefined>;
  section: FilterSection;
};

export async function makeTaxonomyMetadata({ locale, path, page }: Props) {
  const entry = await getPublicTaxonomy(locale, path).catch(() => null);
  return entry ? taxonomyMetadata(entry, taxonomyPageNumber(page)) : { robots: { index: false, follow: false } };
}

async function ProductList({ entry, page, filters }: { entry: CatalogTaxonomy; page: number; filters: string }) {
  const t = await getTranslations('taxonomy');
  const selected = page === 1 && !filters ? entry : await getPublicTaxonomy(entry.locale, entry.path, page, filters);
  if (!selected) notFound();
  const { products, locale, path } = selected;
  return <Box component="section" aria-label={t('products')}>
    {products.data.length > 0
      ? <Box sx={productGrid} data-testid="product-grid">
        {products.data.map(product => <ProductCard key={product.id} product={product} />)}
      </Box>
      : <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 'var(--radius-lg)' }}>
        <Typography>{t('empty')}</Typography>
      </Paper>}
    {(products.last_page > 1 || page > 1) && <Stack component="nav" direction="row" gap={1} flexWrap="wrap"
      justifyContent="center" alignItems="center" sx={{ mt: 3 }} aria-label={t('pagination')}>
      {page > 1 && <Button href={taxonomyPageHref(locale, path, Math.min(page - 1, products.last_page), filters)}>{t('previous')}</Button>}
      {page <= products.last_page && <Typography>{t('page', { page, total: products.last_page })}</Typography>}
      {page < products.last_page && <Button href={taxonomyPageHref(locale, path, page + 1, filters)}>{t('next')}</Button>}
    </Stack>}
  </Box>;
}

export default async function PublicTaxonomyView({ locale, path, page, query, section }: Props) {
  const [entry, definitions] = await Promise.all([
    getPublicTaxonomy(locale, path),
    getTaxonomyFilters(locale, section).catch(() => null),
  ]);
  if (!entry) notFound();
  const t = await getTranslations('taxonomy');
  const image = productImageUrl(entry.image_url ?? null, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const selectedPage = taxonomyPageNumber(page);
  const productsT = await getTranslations('common.products');
  const requested = filterValues(query);
  const values = definitions ? Object.fromEntries(definitions.map(field => {
    const value = requested[field.key] ?? '';
    return [field.key, Array.isArray(value) && field.control !== 'swatches' ? '' : value];
  })) : requested;
  const filters = filterParams(values).toString();
  return <Section>
    <Stack spacing={{ xs: 3, md: 5 }} sx={{ py: { xs: 3, md: 6 } }}>
      <Paper variant="outlined" component="header" sx={{ overflow: 'hidden', borderRadius: 'var(--radius-lg)' }}>
        {image && <Box component="img" src={image} alt={t('coverAlt', { name: entry.name })}
          sx={{ width: '100%', maxHeight: { xs: 220, md: 400 }, display: 'block', objectFit: 'cover' }} />}
        <Box sx={{ p: { xs: 2, sm: 4 } }}>
          <Typography component="h1" variant="h4" sx={{ overflowWrap: 'anywhere' }}>{entry.name}</Typography>
          {entry.description && <Box className="rich-editor-prose" sx={{ mt: 2, overflowWrap: 'anywhere' }}
            dangerouslySetInnerHTML={{ __html: entry.description }} />}
        </Box>
      </Paper>
      {definitions === null && <Alert severity="warning">{productsT('filterError')}</Alert>}
      {definitions && definitions.length > 0 && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack component="form" method="get" key={filters} spacing={2} aria-label={productsT('filters')}>
          <Typography component="h2" variant="h6">{productsT('filters')}</Typography>
          <FilterFields value={values} definitions={definitions} prefix="taxonomy" />
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button type="submit" variant="contained">{productsT('apply')}</Button>
            {filters && <Button href={taxonomyPageHref(locale, path, 1)}>{productsT('clearAll')}</Button>}
          </Stack>
        </Stack>
      </Paper>}
      <Suspense key={`${selectedPage}:${filters}`} fallback={<Stack spacing={2} role="status" aria-busy="true">
        <Typography>{t('loading')}</Typography>
        <Box sx={productGrid} aria-hidden="true">
          {[1, 2, 3, 4].map(key => <Skeleton key={key} variant="rounded" sx={{ height: { xs: 200, lg: 245 } }} />)}
        </Box>
      </Stack>}>
        <ProductList entry={entry} page={selectedPage} filters={filters} />
      </Suspense>
    </Stack>
  </Section>;
}
