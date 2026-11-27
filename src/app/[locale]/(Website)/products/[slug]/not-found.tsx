"use client";
import { Typography, Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import Section from '@/components/website/ds/Section';
export default function NotFound() {
  const t = useTranslations('common.productDetail');
  return <Section><Stack spacing={3} sx={{ py: 8 }}><Typography component="h1" variant="h4">{t('notFound')}</Typography><Button component={Link} href="/products">{t('back')}</Button></Stack></Section>;
}
