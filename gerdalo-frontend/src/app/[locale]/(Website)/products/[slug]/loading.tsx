"use client";
import { detailGrid, detailPadding } from '@/components/website/products/productDetailLayout';
import { Box, Skeleton, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import styles from '@/components/website/products/ProductDetail.module.css';
import Section from '@/components/website/ds/Section';
export default function Loading() {
  const t = useTranslations('common.productDetail');
  return <div className={styles.page}>
    <Section>
      <Skeleton width="28%" sx={{ mb: 3 }} />
      <Box role="status" aria-label={t('loading')} sx={detailGrid}>
        <Skeleton className={styles.card} variant="rounded" sx={{ aspectRatio: '1 / 1.04', height: 'auto' }} />
        <Stack className={styles.card} spacing={2} sx={{ p: detailPadding }}>
          <Skeleton height={44} />
          <Skeleton width="60%" />
          <Skeleton height={64} />
          <Skeleton height={64} />
          <Skeleton height={52} />
        </Stack>
        <Stack className={styles.card} spacing={2} sx={{ p: detailPadding, gridColumn: { sm: '1 / -1', lg: 'auto' } }}>
          <Skeleton width="60%" />
          <Skeleton height={44} />
          <Skeleton height={56} />
          <Skeleton width="40%" />
        </Stack>
      </Box>
    </Section>
  </div>;
}
