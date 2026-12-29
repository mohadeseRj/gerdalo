import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Alert, Avatar, Box, Breadcrumbs, Button, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { getTranslations } from 'next-intl/server';
import { notFound } from 'next/navigation';
import { FilterFields } from '@/components/website/products/FilterFields';
import ProductCard from '@/components/website/products/ProductCard';
import { Expandable } from '@/components/website/products/productParts';
import { productGrid } from '@/components/website/products/product-grid';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { getTaxonomyFilters, taxonomyPageHref, taxonomyPathname } from '@/lib/catalog-taxonomy-server';
import { getSiteOrigin } from '@/lib/canonical-path';
import { collectionSorts, getCollectionIntro, getCollectionProducts, type CollectionIntro } from '@/lib/collections-server';
import { PageUrls } from '@/lib/pages';
import { productImageUrl } from '@/lib/product-format';
import { robotsFromIndexability } from '@/lib/seo-metadata';
import { taxonomyPageNumber } from '@/lib/taxonomy-locale';
import { filterParams, filterValues } from '@/services/catalogFilterService';
import CollectionActions from './CollectionActions';
import CollectionCards from './CollectionCards';
import CollectionPager from './CollectionPager';
import CollectionToolbar from './CollectionToolbar';
import CoverImage from './CoverImage';
import RetryProducts from './RetryProducts';

export type CollectionRoute = {
  locale: string;
  path: string;
  query: Record<string, string | string[] | undefined>;
};

const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

export async function collectionMetadata({ locale, path, query }: CollectionRoute): Promise<Metadata> {
  const entry = await getCollectionIntro(locale, path).catch(() => null);
  if (!entry) return { robots: { index: false, follow: false } };
  const page = taxonomyPageNumber(query.page);
  const origin = getSiteOrigin();
  const title = entry.seo.title || (entry.designer_name ? `${entry.name} | ${entry.designer_name}` : entry.name);
  const description = entry.seo.description
    || entry.description?.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160) || undefined;
  const image = productImageUrl(entry.image_url ?? entry.fallback_image_url, api);
  // Sorted and filtered addresses are not listed; a designer's collection never is (F-444).
  const narrowed = ['sort', 'category', 'filters'].some(key => Object.keys(query).some(name => name === key || name.startsWith(key + '[')));
  return {
    title,
    description,
    robots: robotsFromIndexability(entry.is_indexable && !narrowed),
    openGraph: { title, description, ...(image && { images: [image] }) },
    alternates: {
      canonical: origin + taxonomyPageHref(entry.locale, entry.path, page),
      languages: Object.fromEntries(Object.entries(entry.localized_paths)
        .map(([code, localized]) => [code, origin + taxonomyPathname(code, localized)])),
    },
    other: { 'catalog-taxonomy-paths': JSON.stringify(entry.localized_paths) },
  };
}

export default async function CollectionView({ locale, path, query }: CollectionRoute) {
  const entry = await getCollectionIntro(locale, path);
  if (!entry) notFound();
  const [t, home] = await Promise.all([getTranslations('taxonomy'), getTranslations('common.products')]);
  const trail = entry.designer
    ? [{ label: t('designers'), href: PageUrls.Website.Designers }, { label: entry.designer.name, href: entry.designer.path + '/' }]
    : [{ label: t('collections'), href: PageUrls.Website.Collections }];

  return <Section>
    <Stack spacing={{ xs: 2, md: 3 }} sx={{ py: { xs: 2, md: 4 } }}>
      <Breadcrumbs aria-label={t('breadcrumb')} sx={{ '& ol': { flexWrap: 'nowrap', overflowX: 'auto' }, '& li': { whiteSpace: 'nowrap' } }}>
        <Link href="/" prefetch={false}>{home('home')}</Link>
        {trail.map(item => <Link key={item.href} href={item.href} prefetch={false}>{item.label}</Link>)}
        <Typography color="text.primary" aria-current="page">{entry.name}</Typography>
      </Breadcrumbs>
      <Paper variant="outlined" component="header" sx={{ overflow: 'hidden', borderRadius: 'var(--radius-lg)' }}>
        {(entry.image_url || entry.fallback_image_url) && <Box sx={{ height: { xs: 200, md: 360 }, bgcolor: 'var(--paper-100)' }}>
          <CoverImage cover={entry.image_url} fallback={entry.fallback_image_url} alt={t('coverAlt', { name: entry.name })} eager />
        </Box>}
        <Stack spacing={1.5} alignItems="flex-start" sx={{ p: { xs: 2, sm: 4 }, overflowWrap: 'anywhere' }}>
          <Stack direction="row" alignItems="center" gap={1} sx={{ width: '100%' }}>
            <Typography component="h1" variant="h4" fontWeight={800} sx={{ flex: 1, minWidth: 0 }}>{entry.name}</Typography>
            <CollectionActions id={entry.id} name={entry.name} />
          </Stack>
          {entry.designer && <Link href={entry.designer.path + '/'} prefetch={false}
            style={{ display: 'flex', alignItems: 'center', gap: 8, color: 'var(--ink-900)' }}>
            <Avatar alt="" src={entry.designer.avatar_url ?? undefined} sx={{ width: 36, height: 36 }} />
            <Typography component="span" fontWeight={700}>{entry.designer.name}</Typography>
          </Link>}
          {entry.description && <Box sx={{ width: '100%' }}>
            <Expandable more={t('more')} less={t('less')}>
              <Box className="rich-editor-prose" sx={entry.description.includes('<') ? undefined : { whiteSpace: 'pre-line' }}
                dangerouslySetInnerHTML={{ __html: entry.description }} />
            </Expandable>
          </Box>}
          <Typography variant="body2" sx={{ color: 'var(--ink-400)' }}>{t('productsCount', { count: entry.products_count })}</Typography>
        </Stack>
      </Paper>
      <Suspense fallback={<Stack spacing={2} role="status" aria-busy="true">
        <Typography>{t('loading')}</Typography>
        <Box sx={productGrid} aria-hidden="true">
          {[1, 2, 3, 4].map(key => <Skeleton key={key} variant="rounded" sx={{ height: { xs: 200, lg: 245 } }} />)}
        </Box>
      </Stack>}>
        <Products entry={entry} path={path} query={query} />
      </Suspense>
    </Stack>
  </Section>;
}

async function Products({ entry, path, query }: { entry: CollectionIntro; path: string; query: CollectionRoute['query'] }) {
  const [t, productsT, definitions] = await Promise.all([
    getTranslations('taxonomy'), getTranslations('common.products'),
    getTaxonomyFilters(entry.locale, entry.designer ? 'designer_collections' : 'collections').catch(() => null),
  ]);
  const requested = filterValues(query);
  const values = definitions ? Object.fromEntries(definitions.map(field => {
    const value = requested[field.key] ?? '';
    return [field.key, Array.isArray(value) && field.control !== 'swatches' ? '' : value];
  })) : requested;
  const params = filterParams(values);
  const single = (value: string | string[] | undefined) => typeof value === 'string' ? value : '';
  const sort = collectionSorts.find(value => value === single(query.sort));
  if (sort) params.set('sort', sort);
  if (/^[1-9]\d*$/.test(single(query.category))) params.set('category', single(query.category));
  const filters = params.toString();
  const page = taxonomyPageNumber(query.page);
  const result = await getCollectionProducts(entry.locale, path, page, filters).catch(() => undefined);
  if (result === null) notFound();
  if (!result) return <RetryProducts />;
  const narrowed = [...params.keys()].some(key => key !== 'sort');

  return <>
    {!result.unavailable && <>
      <CollectionToolbar path={entry.path} query={filters} sorts={collectionSorts} categories={result.categories} />
      {definitions && definitions.length > 0 && <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack component="form" method="get" key={filters} spacing={2} aria-label={productsT('filters')}>
          <Typography component="h2" variant="h6">{productsT('filters')}</Typography>
          <FilterFields value={values} definitions={definitions} prefix="taxonomy" />
          {sort && <input type="hidden" name="sort" value={sort} />}
          {params.get('category') && <input type="hidden" name="category" value={params.get('category')!} />}
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button type="submit" variant="contained">{productsT('apply')}</Button>
            {narrowed && <Button href={taxonomyPageHref(entry.locale, entry.path, 1)}>{productsT('clearAll')}</Button>}
          </Stack>
        </Stack>
      </Paper>}
    </>}
    <Box component="section" aria-label={t('products')}>
      {result.unavailable ? <Alert severity="info">{t('unavailable')}</Alert>
        : result.products.data.length > 0 ? <Box sx={productGrid} data-testid="product-grid">
          {result.products.data.map(product => <ProductCard key={product.id} product={product} />)}
        </Box>
          : <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 'var(--radius-lg)' }}>
            <Typography>{t('empty')}</Typography>
          </Paper>}
      {!result.unavailable && <CollectionPager label={t('pagination')} path={entry.path} query={filters}
        page={result.products.current_page} pages={result.products.last_page} />}
    </Box>
    {result.others.length > 0 && <Box component="section" aria-labelledby="other-collections" sx={{ pt: 2 }}>
      <Typography id="other-collections" component="h2" variant="h5" sx={{ mb: 2 }}>{t('others')}</Typography>
      <CollectionCards collections={result.others} heading="h3" />
    </Box>}
  </>;
}
