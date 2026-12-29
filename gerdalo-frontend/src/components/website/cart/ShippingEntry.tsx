'use client';

import { Alert, Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import AddressSection from '@/components/website/checkout/AddressSection';
import DeliverySection from '@/components/website/checkout/DeliverySection';
import ProfileCompletion from '@/components/website/checkout/ProfileCompletion';
import { card } from '@/components/website/checkout/parts';
import Section from '@/components/website/ds/Section';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { buildSignInUrl } from '@/lib/redirects';
import { useRouter } from '@/lib/router';
import { cartLoadProblem, cartProblem, cartService, clock, type Shipping } from '@/services/cartService';
import { useMoney, useNow } from './parts';

/** Entering shipping reserves the cart; address, method and time are chosen on this one page (F-242 to F-254). */
export default function ShippingEntry() {
  const t = useTranslations('common.shoppingCart');
  const text = useTranslations('common.checkoutShipping');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const { user, loading } = useAuth();
  const { cart, skew, run } = useCart();
  const [failed, setFailed] = useState<string>();
  const [retry, setRetry] = useState(0);
  const [entered, setEntered] = useState(false);
  const [state, setState] = useState<Shipping>();
  const [stateFailed, setStateFailed] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const turn = useRef(0);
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

  const load = useCallback(async () => {
    const mine = ++turn.current;
    setStateFailed(false);
    try {
      const next = await cartService.shipping(locale);
      if (mine === turn.current) setState(next);
    } catch {
      if (mine === turn.current) setStateFailed(true);
    }
  }, [locale]);

  // A change of goods, from here or another tab, can change the cost and the time.
  const goods = cart?.lines.map(line => `${line.id}:${line.quantity}:${line.total}:${line.problem}`).join();
  useEffect(() => {
    if (!entered) return;
    setConfirmed(false);
    void load();
  }, [entered, goods, load]);

  async function change(action: () => Promise<Shipping>, done?: () => void) {
    const mine = ++turn.current;
    setBusy(true);
    setError('');
    setConfirmed(false);
    try {
      const next = await action();
      if (mine !== turn.current) return;
      setState(next);
      done?.();
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : undefined;
      // The page is read again, so what became unavailable explains itself.
      if (code === 'slot') setError(text('slotTaken'));
      else if (code === 'method') setError(text('methodGone'));
      else setError(reason instanceof ApiError && reason.status === 409 ? '' : reason instanceof ApiError && !reason.status ? t(cartProblem(reason)) : text('saveError'));
      await load();
    } finally {
      setBusy(false);
    }
  }

  const problem = state?.problem;
  const needs = problem === 'profile' || problem === 'address' || problem === 'method' || problem === 'slot' ? text(`need_${problem}`)
    : problem === 'blocked' ? t('blocked') : '';
  const proceed = <Button variant="contained" size="large" loading={busy} disabled={!state || !!problem}
    onClick={() => void change(() => cartService.confirmShipping(locale), () => setConfirmed(true))}>{text('toPayment')}</Button>;
  const row = (label: string, value: string, strong = false) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography fontWeight={strong ? 800 : 400}>{label}</Typography><Typography fontWeight={strong ? 800 : 400}>{value}</Typography>
  </Stack>;

  return <Box sx={{ py: { xs: 2, md: 4 }, pb: { xs: 16, md: 4 } }}><Section>
    <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' }, mb: 2 }}>{t('shippingTitle')}</Typography>
    {failed ? <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t(failed)}</Alert>
      : !entered || !cart?.reservation ? <LinearProgress />
        : <>
          <Alert severity="info" role="timer" sx={{ mb: 2 }}>{t('reserved', { time: clock(Date.parse(cart.reservation.expires_at) - now, locale) })}</Alert>
          {stateFailed && <Alert severity="error" sx={{ mb: 2 }} action={<Button onClick={() => void load()}>{t('retry')}</Button>}>{text('loadError')}</Alert>}
          {!state ? !stateFailed && <LinearProgress />
            : <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(280px,360px)' } }}>
              <Stack gap={2} sx={{ minWidth: 0 }}>
                {state.profile_missing.length > 0 && <ProfileCompletion missing={state.profile_missing} onSaved={() => void load()} />}
                <AddressSection selected={state.address_id} missing={state.profile_missing.join()} busy={busy} onChanged={() => void load()}
                  onSelect={address_id => void change(() => cartService.selectShipping(locale, { address_id }))} />
                <DeliverySection state={state} lines={cart.lines} busy={busy}
                  select={choice => void change(() => cartService.selectShipping(locale, choice))} />
              </Stack>
              <Paper component="aside" sx={{ ...card, position: { md: 'sticky' }, top: { md: 88 } }}>
                <Stack gap={1.5}>
                  {row(text('goods'), money(state.goods))}
                  {row(text('shippingCost'), state.shipping === null ? text('chooseMethodCost') : state.shipping ? money(state.shipping) : text('free'))}
                  <Box sx={{ borderTop: '1px solid var(--line)', pt: 1.5 }}>{row(text('payable'), money(state.total), true)}</Box>
                  {error && <Alert severity="error">{error}</Alert>}
                  {confirmed && <Alert severity="success">{text('paymentSoon')}</Alert>}
                  {needs && <Typography variant="caption" color="text.secondary">{needs}</Typography>}
                  <Box sx={{ display: { xs: 'none', md: 'grid' } }}>{proceed}</Box>
                  <Button component={Link} href="/cart" variant="text">{t('backToCart')}</Button>
                </Stack>
              </Paper>
              <Paper sx={{ display: { xs: 'block', md: 'none' }, position: 'fixed', insetInline: 0, bottom: 0, zIndex: 1100, borderTop: '1px solid var(--line)', bgcolor: 'var(--paper-0)', borderRadius: 0, p: 1.5, pb: 'calc(12px + env(safe-area-inset-bottom))' }}>
                <Stack gap={1}>
                  {confirmed && <Alert severity="success">{text('paymentSoon')}</Alert>}
                  {error && <Alert severity="error">{error}</Alert>}
                  <Stack direction="row" justifyContent="space-between" alignItems="center" gap={2}>
                    <Box><Typography variant="caption">{text('payable')}</Typography><Typography fontWeight={800}>{money(state.total)}</Typography></Box>
                    {proceed}
                  </Stack>
                </Stack>
              </Paper>
            </Box>}
        </>}
  </Section></Box>;
}
