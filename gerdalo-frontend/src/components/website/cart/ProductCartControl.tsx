'use client';

import ShoppingCartOutlinedIcon from '@mui/icons-material/ShoppingCartOutlined';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { useRouter } from '@/lib/router';
import { cartProblem, cartService, type Cart } from '@/services/cartService';
import { QuantityControl } from './parts';

/** The cart line of one ready combination, if it is in the cart. */
export function useCartLine(productId: number, variantId?: number) {
  return useCart().cart?.lines.find(line => line.kind === 'ready' && line.product_id === productId && line.variant_id === variantId);
}

/** "Add to cart", then the quantity of that combination (F-138). */
export default function ProductCartControl({ productId, variantId, price, disabled, compact, buttonClassName }: {
  productId: number; variantId: number; price: number; disabled: boolean; compact?: boolean; buttonClassName?: string;
}) {
  const t = useTranslations('common.shoppingCart');
  const locale = useLocale();
  const router = useRouter();
  const { user } = useAuth();
  const { run, reload } = useCart();
  const line = useCartLine(productId, variantId);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (user?.type === 'admin') return null;

  async function act(action: () => Promise<Cart>) {
    setBusy(true);
    setError('');
    try {
      await run(action);
    } catch (reason) {
      setError(t(cartProblem(reason)));
      // Stock or price changed: show the current state of this combination.
      reload();
      router.refresh();
    } finally {
      setBusy(false);
    }
  }

  return <Stack gap={1} sx={{ minWidth: 0 }}>
    {line ? <>
      <QuantityControl line={line} busy={busy} remove={() => void act(() => cartService.remove(locale, line.id))}
        change={quantity => void act(() => cartService.quantity(locale, line.id, quantity))} />
      {!compact && <>
        <Typography variant="body2" fontWeight={700} role="status">{t('inCart')}</Typography>
        <Button component={Link} href="/cart" variant="text" sx={{ alignSelf: 'flex-start' }}>{t('viewFull')}</Button>
      </>}
    </> : <Button variant="contained" className={buttonClassName}
      startIcon={buttonClassName && <ShoppingCartOutlinedIcon />} size={compact ? 'medium' : 'large'} disabled={disabled} loading={busy}
      onClick={() => void act(() => cartService.add(locale, { product_id: productId, variant_id: variantId, expected: price }))}>{t('add')}</Button>}
    {error && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
  </Stack>;
}
