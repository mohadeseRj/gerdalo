'use client';

import { Alert, Button, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { accountOrders, type Reorder } from '@/services/accountOrdersService';
import { usePress } from '@/lib/use-press';

/** "Order again": says what reached the cart and why anything else did not (F-314). */
export default function ReorderButton({ order, variant = 'contained' }: { order: number; variant?: 'contained' | 'outlined' }) {
  const t = useTranslations('common.accountOrders');
  const locale = useLocale();
  const { reload } = useCart();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Reorder>();
  const [failed, setFailed] = useState(false);
  const press = usePress();

  async function again() {
    setBusy(true);
    setFailed(false);
    setResult(undefined);
    try {
      setResult(await accountOrders.reorder(locale, order, press.id()));
      press.done();
      reload();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <Stack spacing={1} alignItems="flex-start">
    <Button size="small" variant={variant} disabled={busy} onClick={() => void again()}>{t('reorder')}</Button>
    {failed && <Alert severity="error">{t('actionError')}</Alert>}
    {result && <Alert severity={result.added ? (result.unavailable.length ? 'warning' : 'success') : 'error'}
      action={result.added > 0 && <Button component={Link} href="/cart" size="small" variant="text">{t('viewCart')}</Button>}>
      <Typography variant="body2">{result.added ? t('reordered', { count: result.added }) : t('nothingReordered')}</Typography>
      {result.unavailable.map((item, index) => <Typography key={index} variant="body2">
        {item.name}: {t(`unavailable.${item.reason}`)}
      </Typography>)}
    </Alert>}
  </Stack>;
}
