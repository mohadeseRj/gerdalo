'use client';

import { useTransition } from 'react';
import { Alert, Button } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';

export default function RetryProducts() {
  const t = useTranslations('taxonomy');
  const router = useRouter();
  const [pending, start] = useTransition();
  return <Alert severity="error" action={<Button loading={pending} onClick={() => start(() => router.refresh())}>{t('retry')}</Button>}>
    {t('productsError')}
  </Alert>;
}
