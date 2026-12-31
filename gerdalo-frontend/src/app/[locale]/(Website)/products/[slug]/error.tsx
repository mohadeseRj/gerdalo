"use client";
import { Alert, Button } from '@mui/material';
import { useTranslations } from 'next-intl';
import styles from '@/components/website/products/ProductDetail.module.css';
import Section from '@/components/website/ds/Section';
export default function ErrorPage() {
  const t = useTranslations('common.productDetail');
  return <div className={styles.page}><Section><Alert severity="error" sx={{ my: 5 }} action={<Button onClick={() => window.location.reload()}>{t('retry')}</Button>}>{t('error')}</Alert></Section></div>;
}
