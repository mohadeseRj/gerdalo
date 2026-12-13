'use client';

import { Box, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import type { TaxonomyLink } from '@/types/taxonomy';

export default function TaxonomyLinks({ collections = [], tags = [], designer = false }: {
  collections?: TaxonomyLink[];
  tags?: TaxonomyLink[];
  designer?: boolean;
}) {
  const t = useTranslations('taxonomy');
  if (!collections.length && !tags.length) return null;
  return <Box component="section" sx={{ mt: 4 }} aria-label={t(designer ? 'designerCollections' : 'links')}>
    <Typography component="h2" variant="h5" sx={{ mb: 1.5 }}>{t(designer ? 'designerCollections' : 'links')}</Typography>
    {[{ name: 'collections' as const, rows: collections }, { name: 'tags' as const, rows: tags }].map(({ name, rows }) =>
      rows.length > 0 && <Stack key={name} component="ul" aria-label={t(name)} direction="row" gap={1} flexWrap="wrap"
        sx={{ listStyle: 'none', p: 0, m: 0, mb: 1 }}>
        {rows.map(row => <li key={row.path}>
          <Box component={Link} href={row.path} prefetch={false}
            sx={{ display: 'inline-block', px: 1.5, py: 0.75, border: '1px solid var(--line)', borderRadius: 'var(--radius-md)',
              color: 'text.primary', overflowWrap: 'anywhere', textDecoration: 'underline' }}>{row.name}</Box>
        </li>)}
      </Stack>)}
  </Box>;
}
