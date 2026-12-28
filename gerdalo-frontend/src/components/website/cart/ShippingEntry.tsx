'use client';

import { formatProductPrice } from '@/lib/product-format';
import { Alert, Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Section from '@/components/website/ds/Section';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { buildSignInUrl } from '@/lib/redirects';
import { useRouter } from '@/lib/router';
import { cartLoadProblem, cartService, clock } from '@/services/cartService';
import { lineOptions, useMoney, useNow } from './parts';

/** Entering shipping reserves the cart. Address and delivery choices arrive with the shipping step. */
export default function ShippingEntry() {
  const t = useTranslations('common.shoppingCart');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const { user, loading } = useAuth();
  const { cart, skew, run } = useCart();
  const [failed, setFailed] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [entered, setEntered] = useState(false);
  const now = useNow(entered, skew);

  useEffect(() => {
    if (loading) return;
    if (!user) { router.replace(buildSignInUrl('/cart/?checkout=1')); return; }
    if (user.type === 'admin') { router.replace('/cart/'); return; }
    setFailed(undefined);
    // Signing in may still be merging the guest cart, so that happens first.
    run(() => cartService.merge(locale).then(() => cartService.reserve(locale)))
      .then(() => setEntered(true))
      .catch(error => {
        // A refused reservation is explained on the cart itself.
        if (error instanceof ApiError && error.status === 409) router.replace('/cart/');
        else setFailed(cartLoadProblem(error));
      });
  }, [loading, user?.id, locale, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  // The reservation ended or the cart was emptied: the cart shows what happened.
  useEffect(() => {
    if (entered && cart && (!cart.reservation || !cart.lines.length)) router.replace('/cart/');
  }, [entered, cart, router]);

  return <Box sx={{ py: { xs: 3, md: 5 } }}><Section>
    <Typography variant="body2" color="text.secondary">{t('steps')}</Typography>
    <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' }, my: 2 }}>{t('shippingTitle')}</Typography>
    {failed ? <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t(failed)}</Alert>
      : !entered || !cart?.reservation ? <LinearProgress />
        : <Stack gap={2} sx={{ maxWidth: 640 }}>
          <Alert severity="info" role="timer">{t('reserved', { time: clock(Date.parse(cart.reservation.expires_at) - now, locale) })}</Alert>
          <Paper sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', boxShadow: 'none', p: 2 }}>
            <Stack gap={1}>
              {cart.lines.map(line => <Stack key={line.id} direction="row" justifyContent="space-between" gap={2}>
                <Typography variant="body2" sx={{ overflowWrap: 'anywhere', minWidth: 0 }}>{line.name} {lineOptions(line) && `(${lineOptions(line)})`} × {formatProductPrice(line.quantity, locale)}</Typography>
                <Typography variant="body2" sx={{ flexShrink: 0 }}>{money(line.total ?? 0)}</Typography>
              </Stack>)}
              <Stack direction="row" justifyContent="space-between" sx={{ borderTop: '1px solid var(--line)', pt: 1 }}>
                <Typography fontWeight={800}>{t('total')}</Typography><Typography fontWeight={800}>{money(cart.summary.total)}</Typography>
              </Stack>
            </Stack>
          </Paper>
          <Typography>{t('shippingSoon')}</Typography>
          <Button component={Link} href="/cart" variant="outlined" sx={{ alignSelf: 'flex-start' }}>{t('backToCart')}</Button>
        </Stack>}
  </Section></Box>;
}
