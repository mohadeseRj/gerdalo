"use client";
import { Typography, Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import styles from '@/components/website/products/ProductDetail.module.css';
import Section from '@/components/website/ds/Section';
export default function NotFound() {
  const t = useTranslations('common.designPage');
  return <div className={styles.page}><Section><Stack spacing={3} sx={{ py: 8 }}><Typography component="h1" variant="h4">{t('notFound')}</Typography><Button component={Link} href="/products?type=design">{t('back')}</Button></Stack></Section></div>;
}
