'use client';

import { CheckCircle, Error as ErrorIcon, HourglassTop } from '@mui/icons-material';
import { Alert, Box, Button, LinearProgress, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { locationName, type AddressProvince } from '@/components/website/account/addresses/addressTypes';
import { useMoney, useNow } from '@/components/website/cart/parts';
import DesignContactForm from '@/components/website/design/DesignContactForm';
import Section from '@/components/website/ds/Section';
import { useAuth } from '@/contexts/AuthContext';
import { useCart } from '@/contexts/CartContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { buildSignInUrl } from '@/lib/redirects';
import { useRouter } from '@/lib/router';
import { cartService, clock, type OrderResult } from '@/services/cartService';
import { card, day, hour } from './parts';

/** What became of one payment (F-266): paid, not paid, not known yet, out of time, or for finance. */
export default function PaymentResult() {
  const t = useTranslations('common.checkoutResult');
  const packText = useTranslations('common.designPacks');
  const delivery = useTranslations('common.checkoutShipping');
  const locale = useLocale();
  const router = useRouter();
  const money = useMoney();
  const id = Number(useSearchParams().get('order'));
  const { user, loading } = useAuth();
  const { run, reload } = useCart();
  const [order, setOrder] = useState<OrderResult>();
  const [failed, setFailed] = useState<'load' | 'missing'>();
  const [busy, setBusy] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const [skew, setSkew] = useState(0);
  const turn = useRef(0);
  const now = useNow(order?.result === 'failed', skew);
  const buyer = user?.type === 'customer' || user?.type === 'designer';

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(buildSignInUrl(`/checkout/result/?order=${id}`));
    else if (user.type === 'admin' || !id) router.replace('/cart/');
  }, [loading, user, id, router]);

  const show = useCallback((next: OrderResult) => {
    // A manual order waits for payment on its own link page.
    if (next.link && next.status === 'pending_payment') { router.replace(`/pay/${next.link}/`); return; }
    setOrder(next);
    setSkew(Date.parse(next.now) - Date.now());
    setFailed(undefined);
  }, [router]);

  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const next = await cartService.order(locale, id);
      if (mine === turn.current) show(next);
    } catch (reason) {
      if (mine === turn.current) setFailed(reason instanceof ApiError && reason.status === 404 ? 'missing' : 'load');
    }
  }, [locale, id, show]);

  useEffect(() => {
    if (buyer && id) void load();
  }, [buyer, id, load]);

  // The result is looked for until it is definite; a finished reservation is checked too.
  const waiting = order?.result === 'unknown' || order?.result === 'failed';
  useEffect(() => {
    if (!waiting) return;
    const timer = setInterval(() => void load(), order?.result === 'unknown' ? 5000 : 30000);
    return () => clearInterval(timer);
  }, [waiting, order?.result, load]);
  const left = order?.reserved_until ? Date.parse(order.reserved_until) - now : 0;
  useEffect(() => {
    if (order?.result === 'failed' && left <= 0) void load();
  }, [order?.result, left <= 0, load]); // eslint-disable-line react-hooks/exhaustive-deps

  // A paid order emptied the cart.
  useEffect(() => { if (order?.result === 'paid') reload(); }, [order?.result, reload]);

  async function act(action: () => Promise<void>) {
    setBusy(true);
    setActionFailed(false);
    try {
      await action();
    } catch {
      setActionFailed(true);
      setBusy(false);
      void load();
    }
  }

  // The same order is paid again; anything that changed meanwhile is confirmed on the payment page.
  const retry = () => act(async () => {
    try {
      const payment = await cartService.pay(locale, order!.quote, order!.gateway ?? undefined);
      if (payment.url) window.location.assign(payment.url);
      else { setBusy(false); await load(); }
    } catch (reason) {
      if (!(reason instanceof ApiError) || !reason.status) throw reason;
      router.push('/checkout/payment/');
    }
  });
  const backToCart = () => act(async () => {
    await cartService.cancelOrder(locale, id);
    router.push('/cart/');
  });
  const addAgain = () => act(async () => {
    await run(() => cartService.restore(locale));
    router.push('/cart/');
  });

  const Icon = order?.result === 'paid' ? CheckCircle : order?.result === 'unknown' ? HourglassTop : ErrorIcon;
  const color = order?.result === 'paid' ? 'success.main' : order?.result === 'unknown' || order?.result === 'mismatch' ? 'warning.main' : 'error.main';
  const row = (label: string, value: React.ReactNode) => <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" gap={{ xs: 0.25, sm: 2 }}>
    <Typography color="text.secondary">{label}</Typography>
    <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere', textAlign: { sm: 'end' } }}>{value}</Typography>
  </Stack>;

  const content = () => {
    if (failed === 'missing') return <Alert severity="error">{t('missing')}</Alert>;
    if (!order) return failed
      ? <Alert severity="error" action={<Button onClick={() => void load()}>{t('retry')}</Button>}>{t('loadError')}</Alert>
      : <LinearProgress aria-label={t('title')} />;
    const { delivery: parcel, address } = order;
    const time = parcel.reschedule ? t('newTime') : parcel.kind === 'courier'
      ? `${day(parcel.date!, locale, true)}${locale === 'fa' ? '، ' : ', '}${delivery('slot', { from: hour(parcel.slot?.from ?? '', locale), to: hour(parcel.slot?.to ?? '', locale) })}`
      : parcel.from === parcel.to ? delivery('rangeOne', { from: day(parcel.from!, locale) })
        : delivery('range', { from: day(parcel.from!, locale), to: day(parcel.to!, locale) });
    const number = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', { useGrouping: false }).format(order.id);
    const track = <Button component={Link} href={`/account/orders/${order.id}`} variant="contained">{t('track')}</Button>;

    return <Paper sx={card}>
      <Stack gap={2}>
        <Stack alignItems="center" gap={1} textAlign="center">
          <Icon sx={{ fontSize: 48, color }} aria-hidden />
          <Typography component="h1" variant="h5" fontWeight={800} role="status">{t(`${order.result}Title`)}</Typography>
          {order.result !== 'paid' && order.result !== 'failed' && order.result !== 'expired' && order.result !== 'cancelled' && <Typography color="text.secondary">{t(`${order.result}Body`)}</Typography>}
        </Stack>
        {row(t('order'), <bdi>{number}</bdi>)}
        {row(t('amount'), money(order.total))}
        {/* The order is paid whatever happens to this form (F-283, F-284). */}
        {order.result === 'paid' && order.design?.open && (order.design.stage === 'contact'
          ? <DesignContactForm order={order.id} design={order.design} onSaved={design => setOrder({ ...order, design })} />
          : <Alert severity="success">{packText('saved')}</Alert>)}
        {order.result === 'paid' && <>
          {order.tracking && row(t('tracking'), <bdi>{order.tracking}</bdi>)}
          {row(t('delivery'), `${parcel.name} — ${time}`)}
          {row(t('address'), <>
            {address.recipient} <bdi>{address.phone}</bdi><br />
            {locationName(address.province as unknown as AddressProvince, locale)}{locale === 'fa' ? '، ' : ', '}
            {locationName(address.city as unknown as AddressProvince, locale)}{locale === 'fa' ? '، ' : ', '}{address.line}
          </>)}
        </>}
        {order.result === 'failed' && <>
          {order.pack && <Alert severity="warning">{packText('noCancel')}</Alert>}
          {left > 0 && <Alert severity="info" role="timer">{t('timeLeft', { time: clock(left, locale) })}</Alert>}
          <Typography variant="body2" color="text.secondary">{t('bankNote')}</Typography>
        </>}
        {actionFailed && <Alert severity="error">{t('actionError')}</Alert>}
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} justifyContent="center">
          {order.result === 'paid' && <>{track}<Button component={Link} href="/products" variant="outlined">{t('shop')}</Button></>}
          {order.result === 'failed' && <>
            <Button variant="contained" disabled={busy} onClick={() => void retry()}>{t('retryPay')}</Button>
            <Button variant="outlined" disabled={busy} onClick={() => void backToCart()}>{t('backToCart')}</Button>
          </>}
          {order.result === 'cancelled' && <Button component={Link} href="/cart" variant="contained">{t('backToCart')}</Button>}
          {order.result === 'expired' && <Button variant="contained" disabled={busy} onClick={() => void addAgain()}>{t('addAgain')}</Button>}
          {(order.result === 'unknown' || order.result === 'mismatch' || order.result === 'refund') && track}
        </Stack>
      </Stack>
    </Paper>;
  };

  return <Box sx={{ py: { xs: 2, md: 4 } }}><Section>
    <Box sx={{ maxWidth: 560, mx: 'auto' }}>{content()}</Box>
  </Section></Box>;
}
