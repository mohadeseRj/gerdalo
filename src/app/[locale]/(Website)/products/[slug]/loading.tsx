"use client";
import { Skeleton, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import Section from '@/components/website/ds/Section';
export default function Loading() {
  const t = useTranslations('common.productDetail');
  return <Section><Stack role="status" aria-label={t('loading')} spacing={2} sx={{ py: 5 }}><Skeleton variant="rounded" height={320} /><Skeleton height={50} /><Skeleton height={160} /></Stack></Section>;
}
