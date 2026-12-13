import { Suspense } from 'react';
import { Box, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import Section from '@/components/website/ds/Section';
import { productImageUrl } from '@/lib/product-format';
import { getPublicTaxonomy, taxonomyMetadata, taxonomyPageHref, type CatalogTaxonomy } from '@/lib/catalog-taxonomy-server';
import { taxonomyPageNumber } from '@/lib/taxonomy-locale';
import ProductCard from './ProductCard';
import { productGrid } from './product-grid';

type Props = {
  locale: string;
  path: string;
  page: string | string[] | undefined;
};

export async function makeTaxonomyMetadata({ locale, path, page }: Props) {
  const entry = await getPublicTaxonomy(locale, path).catch(() => null);
  return entry ? taxonomyMetadata(entry, taxonomyPageNumber(page)) : { robots: { index: false, follow: false } };
}

async function ProductList({ entry, page }: { entry: CatalogTaxonomy; page: number }) {
  const t = await getTranslations('taxonomy');
  const selected = page === 1 ? entry : await getPublicTaxonomy(entry.locale, entry.path, page);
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
      {page > 1 && <Button href={taxonomyPageHref(locale, path, Math.min(page - 1, products.last_page))}>{t('previous')}</Button>}
      {page <= products.last_page && <Typography>{t('page', { page, total: products.last_page })}</Typography>}
      {page < products.last_page && <Button href={taxonomyPageHref(locale, path, page + 1)}>{t('next')}</Button>}
    </Stack>}
  </Box>;
}

export default async function PublicTaxonomyView({ locale, path, page }: Props) {
  const entry = await getPublicTaxonomy(locale, path);
  if (!entry) notFound();
  const t = await getTranslations('taxonomy');
  const image = productImageUrl(entry.image_url ?? null, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const selectedPage = taxonomyPageNumber(page);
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
      <Suspense key={selectedPage} fallback={<Stack spacing={2} role="status" aria-busy="true">
        <Typography>{t('loading')}</Typography>
        <Box sx={productGrid} aria-hidden="true">
          {[1, 2, 3, 4].map(key => <Skeleton key={key} variant="rounded" sx={{ height: { xs: 200, lg: 245 } }} />)}
        </Box>
      </Stack>}>
        <ProductList entry={entry} page={selectedPage} />
      </Suspense>
    </Stack>
  </Section>;
}
