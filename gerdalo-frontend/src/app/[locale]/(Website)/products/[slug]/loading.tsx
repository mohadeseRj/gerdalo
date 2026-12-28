"use client";
import { Box, Skeleton, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import Section from '@/components/website/ds/Section';
export default function Loading() {
  const t = useTranslations('common.productDetail');
  return <Section><Box role="status" aria-label={t('loading')} sx={{
    py: 5, display: 'grid', gap: 3, gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'repeat(2,minmax(0,1fr))', lg: '5fr 4fr 3fr' },
  }}>
    <Skeleton variant="rounded" sx={{ aspectRatio: '1', height: 'auto' }} />
    <Stack spacing={2}><Skeleton height={50} /><Skeleton height={32} /><Skeleton variant="rounded" height={160} /></Stack>
    <Skeleton variant="rounded" height={320} />
  </Box></Section>;
}
