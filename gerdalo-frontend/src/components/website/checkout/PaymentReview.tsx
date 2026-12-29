'use client';

import { Alert, Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useMoney, useNow } from '@/components/website/cart/parts';
import Section from '@/components/website/ds/Section';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { buildSignInUrl } from '@/lib/redirects';
import { useRouter } from '@/lib/router';
import { cartProblem, cartService, clock, type Checkout } from '@/services/cartService';
import DiscountCodeField from './DiscountCodeField';
import { PayButton, PayOptions, usePayment } from './PayPanel';
import { card } from './parts';
import ReviewSections from './ReviewSections';

const CODE_PROBLEMS = ['code_invalid', 'code_time', 'code_capacity', 'code_goods'];

/** The final review before paying: everything is shown once, with the discount code (F-255 to F-259). */
export default function PaymentReview() {
  const t = useTranslations('common.checkoutPayment');
  const packText = useTranslations('common.designPacks');
  const shoppingCart = useTranslations('common.shoppingCart');
  const delivery = useTranslations('common.checkoutShipping');
  const pricing = useTranslations('common.pricing');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const { user, loading } = useAuth();
  const { cart, skew, failed: cartFailed, reload } = useCart();
  const [state, setState] = useState<Checkout>();
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [codeError, setCodeError] = useState('');
  const [error, setError] = useState('');
  const turn = useRef(0);
  // Paying empties the cart; that must not send a buyer who is leaving back to the cart.
  const leaving = useRef(false);
  const now = useNow(!!cart?.reservation, skew);
  const buyer = user?.type === 'customer' || user?.type === 'designer';

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(buildSignInUrl('/checkout/payment/'));
    else if (user.type === 'admin') router.replace('/cart/');
  }, [loading, user, router]);

  // An empty cart goes back to the cart; a cart without a reservation reserves on the shipping page first.
  useEffect(() => {
    if (!buyer || !cart || leaving.current) return;
    if (!cart.lines.length) router.replace('/cart/');
    else if (!cart.reservation) router.replace('/checkout/shipping/');
  }, [buyer, cart, router]);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    setFailed(false);
    try {
      const next = await cartService.checkout(locale);
      if (mine === turn.current) setState(next);
    } catch {
      if (mine === turn.current) setFailed(true);
    }
  }, [locale]);

  const paying = usePayment({ state, reload: async () => { reload(); await load(); }, onLeave: () => { leaving.current = true; } });

  // A change of goods, from here or another tab, changes the code, the cost and the total (F-258).
  const goods = cart?.lines.map(line => `${line.id}:${line.quantity}:${line.total}:${line.problem}`).join();
  const reserved = !!cart?.reservation && !!cart.lines.length;
  useEffect(() => {
    if (buyer && reserved) void load();
  }, [buyer, reserved, goods, load]);

  // Something on the shipping page is missing or stopped fitting, for example a full courier time (F-252).
  const incomplete = !!state?.shipping.problem;
  useEffect(() => {
    if (incomplete) router.replace('/checkout/shipping/');
  }, [incomplete, router]);

  async function change(action: () => Promise<Checkout>) {
    const mine = ++turn.current;
    setBusy(true);
    setError('');
    setCodeError('');
    try {
      const next = await action();
      if (mine === turn.current) setState(next);
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : undefined;
      if (code && CODE_PROBLEMS.includes(code)) setCodeError(code);
      else if (reason instanceof ApiError && reason.status === 429) setCodeError('codeTooMany');
      else if (reason instanceof ApiError && !reason.status) setError(shoppingCart(cartProblem(reason)));
      else setError(delivery('saveError'));
    } finally {
      setBusy(false);
    }
  }

  const row = (label: string, value: string, strong = false, color?: string) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography fontWeight={strong ? 800 : 400}>{label}</Typography>
    <Typography fontWeight={strong ? 800 : 400} color={color} sx={{ flexShrink: 0 }}>{value}</Typography>
  </Stack>;
  const discount = state?.code?.discount ?? 0;

  return <Box sx={{ py: { xs: 2, md: 4 }, pb: { xs: 20, md: 4 } }}><Section>
    <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' }, mb: 2 }}>{t('title')}</Typography>
    {!cart && cartFailed ? <Alert severity="error" action={<Button onClick={reload}>{shoppingCart('retry')}</Button>}>{shoppingCart(cartFailed)}</Alert>
      : <>
        {cart?.reservation && <Alert severity="info" role="timer" sx={{ mb: 2 }}>{shoppingCart('reserved', { time: clock(Date.parse(cart.reservation.expires_at) - now, locale) })}</Alert>}
        {failed && <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => void load()}>{shoppingCart('retry')}</Button>}>{t('loadError')}</Alert>}
        {!state || !cart || !reserved || incomplete ? !failed && <LinearProgress />
          : <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(280px,360px)' } }}>
            <Stack gap={2} sx={{ minWidth: 0 }}>
              <ReviewSections shipping={state.shipping} lines={cart.lines} />
              <DiscountCodeField code={state.code} busy={busy} error={codeError} clearError={() => setCodeError('')}
                apply={code => void change(() => cartService.applyCode(locale, code))}
                remove={() => void change(() => cartService.removeCode(locale))} />
            </Stack>
            <Paper component="aside" sx={{ ...card, position: { md: 'sticky' }, top: { md: 88 } }}>
              <Stack gap={1.5}>
                {row(delivery('goods'), money(state.original))}
                {state.product_discount > 0 && row(t('productDiscount'), money(state.product_discount), false, 'error.main')}
                {discount > 0 && row(t('codeDiscount'), money(discount), false, 'error.main')}
                {state.packs.map(pack => <Fragment key={pack.key}>
                  {row(packText('packFor', { name: pack.name, product: pack.product }), money(pack.price))}
                  {pack.urgent && row(packText('urgent'), money(pack.urgent_fee))}
                </Fragment>)}
                {row(delivery('shippingCost'), state.shipping.shipping ? money(state.shipping.shipping) : delivery('free'))}
                <Box sx={{ borderTop: '1px solid var(--line)', pt: 1.5 }}>{row(t('payable'), money(state.payable), true)}</Box>
                <Typography variant="caption" color="text.secondary">{pricing('notice')}</Typography>
                {error && <Alert severity="error">{error}</Alert>}
                {state.packs.length > 0 && <Alert severity="warning">{packText('noCancel')}</Alert>}
                <PayOptions paying={paying} />
                <Button component={Link} href="/checkout/shipping" variant="text">{t('backToShipping')}</Button>
              </Stack>
            </Paper>
            <Paper sx={{ display: { xs: 'block', md: 'none' }, position: 'fixed', insetInline: 0, bottom: 0, zIndex: 1100, borderTop: '1px solid var(--line)', bgcolor: 'var(--paper-0)', borderRadius: 0, p: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom))' }}>
              <Stack direction="row" justifyContent="space-between" gap={2} sx={{ mb: 1 }}>
                <Typography fontWeight={800}>{t('payable')}</Typography><Typography fontWeight={800}>{money(state.payable)}</Typography>
              </Stack>
              {state.packs.length > 0 && <Typography variant="caption" component="p" sx={{ mb: 1 }} fontWeight={700}>{packText('noCancel')}</Typography>}
              <PayButton paying={paying} />
            </Paper>
          </Box>}
      </>}
  </Section></Box>;
}
