'use client';

import { Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { PageUrls } from '@/lib/pages';

export default function CollectionNotFound() {
  const t = useTranslations('taxonomy');
  return <Section>
    <Stack spacing={2} alignItems="center" sx={{ py: 10, textAlign: 'center' }}>
      <Typography component="h1" variant="h4" fontWeight={800}>{t('notFound')}</Typography>
      <Button component={Link} href={PageUrls.Website.Collections} variant="contained">{t('seeCollections')}</Button>
    </Stack>
  </Section>;
}
