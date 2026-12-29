import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Box, Paper, Skeleton, Stack, Typography } from '@mui/material';
import { getLocale, getTranslations } from 'next-intl/server';
import CollectionCards, { collectionGrid } from '@/components/website/collections/CollectionCards';
import CollectionPager from '@/components/website/collections/CollectionPager';
import LinkButton from '@/components/website/collections/LinkButton';
import CatalogListingHero from '@/components/website/ds/CatalogListingHero';
import Section from '@/components/website/ds/Section';
import { getCanonicalPathname, getSiteOrigin } from '@/lib/canonical-path';
import { getCollectionList } from '@/lib/collections-server';
import { PageUrls } from '@/lib/pages';
import { fetchActivePublicLocales } from '@/lib/public-languages';
import { taxonomyPageNumber } from '@/lib/taxonomy-locale';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [locale, t, params, locales] = await Promise.all([
    getLocale(), getTranslations('taxonomy'), searchParams, fetchActivePublicLocales(),
  ]);
  const page = taxonomyPageNumber(params.page);
  const suffix = page > 1 ? `?page=${page}` : '';
  const address = (code: string) => getSiteOrigin() + getCanonicalPathname(code, ['collections']) + suffix;
  return {
    title: t('collections'),
    description: t('listSubtitle'),
    alternates: { canonical: address(locale), languages: Object.fromEntries(locales.map(code => [code, address(code)])) },
  };
}

export default async function Page({ searchParams }: Props) {
  const [locale, t, common, params] = await Promise.all([
    getLocale(), getTranslations('taxonomy'), getTranslations('common.products'), searchParams,
  ]);
  const page = taxonomyPageNumber(params.page);

  return <Box sx={{ bgcolor: 'var(--paper-0)', pb: 6 }}>
    <CatalogListingHero breadcrumb={t('breadcrumb')} home={common('home')} current={t('collections')}
      title={t('collections')} subtitle={t('listSubtitle')} />
    <Section>
      <Box sx={{ pt: 3 }}>
        <Suspense key={page} fallback={<Box role="status" aria-busy="true" aria-label={t('loading')} sx={collectionGrid}>
          {[1, 2, 3, 4].map(key => <Skeleton key={key} variant="rounded" sx={{ height: { xs: 190, md: 250 } }} />)}
        </Box>}>
          <Cards locale={locale} page={page} />
        </Suspense>
      </Box>
    </Section>
  </Box>;
}

async function Cards({ locale, page }: { locale: string; page: number }) {
  const t = await getTranslations('taxonomy');
  const list = await getCollectionList(locale, page);
  if (!list || list.total === 0) return <Paper variant="outlined" sx={{ p: 5, textAlign: 'center', borderRadius: 'var(--radius-lg)' }}>
    <Stack spacing={2} alignItems="center">
      <Typography>{t('listEmpty')}</Typography>
      <LinkButton href={PageUrls.Website.Products}>{t('seeProducts')}</LinkButton>
    </Stack>
  </Paper>;
  return <>
    <CollectionCards collections={list.data} />
    <CollectionPager label={t('pagination')} path={PageUrls.Website.Collections} query=""
      page={list.current_page} pages={list.last_page} />
  </>;
}
