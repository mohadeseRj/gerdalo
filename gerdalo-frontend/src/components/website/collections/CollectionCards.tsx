import { Box, Card, Typography } from '@mui/material';
import { getTranslations } from 'next-intl/server';
import CardLink from '@/components/website/designers/CardLink';
import type { CollectionCard } from '@/lib/collections-server';
import CoverImage from './CoverImage';

/** Two cards in a row on a phone, three on a tablet, four on a desktop (F-446). */
export const collectionGrid = {
  display: 'grid', gap: { xs: 1.5, md: 2 }, listStyle: 'none', p: 0, m: 0,
  gridTemplateColumns: { xs: 'repeat(2, minmax(0, 1fr))', sm: 'repeat(3, minmax(0, 1fr))', lg: 'repeat(4, minmax(0, 1fr))' },
};

export default async function CollectionCards({ collections, heading = 'h2' }: {
  collections: CollectionCard[]; heading?: 'h2' | 'h3';
}) {
  const t = await getTranslations('taxonomy');
  return <Box component="ul" sx={collectionGrid}>
    {collections.map(collection => <Card component="li" key={collection.path} variant="outlined"
      sx={{ borderRadius: 'var(--radius-lg)', minWidth: 0, bgcolor: 'var(--paper-0)' }}>
      <CardLink href={collection.path}>
        <Box sx={{ aspectRatio: '4 / 3', bgcolor: 'var(--paper-100)' }}>
          <CoverImage cover={collection.image_url} fallback={collection.fallback_image_url} />
        </Box>
        <Box sx={{ p: 1.5, overflowWrap: 'anywhere' }}>
          <Typography component={heading} fontWeight={800}>{collection.name}</Typography>
          <Typography variant="body2" sx={{ color: 'var(--ink-400)' }}>{t('productsCount', { count: collection.products_count })}</Typography>
        </Box>
      </CardLink>
    </Card>)}
  </Box>;
}
