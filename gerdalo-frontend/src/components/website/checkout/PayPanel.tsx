'use client';

import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, FormControl, FormControlLabel, FormLabel, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useMoney } from '@/components/website/cart/parts';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { useRouter } from '@/lib/router';
import { cartService, type Checkout } from '@/services/cartService';

/**
 * Gateway choice, rules and the pay button (F-261, F-262). The button stays locked from the first
 * press until the server answers; the server also refuses to make a second order or payment.
 */
export function usePayment({ state, reload, onLeave }: {
  state?: Checkout;
  /** Reads the review again after a refusal, so the buyer confirms what is true now. */
  reload: () => Promise<void>;
  onLeave: () => void;
}) {
  const t = useTranslations('common.checkoutPayment');
  const locale = useLocale();
  const router = useRouter();
  const [chosen, setChosen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [changed, setChanged] = useState<{ before: number; after: number }>();
  const gateways = state?.gateways ?? [];
  const gateway = gateways.some(item => item.key === chosen) ? chosen : gateways.length === 1 ? gateways[0].key : undefined;
  const free = state?.payable === 0;

  // Coming back from the bank page with the browser's back button must not leave the button locked.
  useEffect(() => {
    const back = (event: PageTransitionEvent) => { if (event.persisted) setBusy(false); };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, []);

  async function pay() {
    if (!state || busy) return;
    setBusy(true);
    setError('');
    setChanged(undefined);
    try {
      const payment = await cartService.pay(locale, state.quote, free ? undefined : gateway);
      onLeave();
      if (payment.url) window.location.assign(payment.url);
      else router.push(`/checkout/result/?order=${payment.order}`);
      return;
    } catch (reason) {
      const known = reason instanceof ApiError ? reason : undefined;
      const data = known?.data as { refused?: string; checkout?: Checkout; order?: number } | undefined;
      if (data?.refused === 'stopped') {
        setError(t('stoppedProduct'));
        await reload();
      } else if (data?.refused === 'changed') {
        setChanged({ before: state.payable, after: data.checkout!.payable });
        await reload();
      } else if (data?.order && (known?.code === 'payment_checking' || known?.code === 'payment_open')) {
        onLeave();
        router.push(`/checkout/result/?order=${data.order}`);
        return;
      } else if (known?.code === 'sales_stopped') setError(known.message);
      else if (known?.code === 'slot') router.push('/checkout/shipping');
      else if (known?.code === 'code_capacity') await reload();
      else if (known?.code === 'stock' || known?.code === 'blocked' || known?.code === 'empty') {
        setError(t('blocked'));
        await reload();
      } else if (known?.code === 'gateway_unavailable') setError(t('gatewayDown'));
      else setError(t('payError'));
    }
    setBusy(false);
  }

  return { gateways, gateway, setChosen, busy, error, changed, setChanged, pay, free };
}

export type Paying = ReturnType<typeof usePayment>;

export function PayButton({ paying }: { paying: Paying }) {
  const t = useTranslations('common.checkoutPayment');
  const ready = paying.free || !!paying.gateway;
  return <Button variant="contained" size="large" fullWidth disabled={paying.busy || !ready} onClick={() => void paying.pay()} sx={{ minHeight: 48 }}>
    {paying.free ? t('placeOrder') : t('pay')}
  </Button>;
}

export function PayOptions({ paying }: { paying: Paying }) {
  const t = useTranslations('common.checkoutPayment');
  const money = useMoney();
  const { gateways, gateway, free, error, changed, setChanged, busy } = paying;
  return <Stack gap={1.5}>
    {!free && gateways.length > 1 && <FormControl disabled={busy}>
      <FormLabel id="payment-gateway">{t('gatewayTitle')}</FormLabel>
      <RadioGroup aria-labelledby="payment-gateway" value={gateway ?? ''} onChange={event => paying.setChosen(event.target.value)}>
        {gateways.map(item => <FormControlLabel key={item.key} value={item.key} control={<Radio />} label={item.name} />)}
      </RadioGroup>
    </FormControl>}
    {!free && !gateways.length && <Alert severity="warning">{t('noGateway')}</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    <PayButton paying={paying} />
    <Typography variant="body2" color="text.secondary">
      {t.rich('terms', { link: chunks => <Link href="/terms" style={{ textDecoration: 'underline' }}>{chunks}</Link> })}
    </Typography>
    <Dialog open={!!changed} onClose={() => setChanged(undefined)} aria-labelledby="payment-changed">
      <DialogTitle id="payment-changed">{t('changedTitle')}</DialogTitle>
      <DialogContent>
        <DialogContentText>{t('changedBody')}</DialogContentText>
        {changed && changed.before !== changed.after && <Typography sx={{ mt: 1.5, fontWeight: 800 }}>
          {t('changedPayable', { from: money(changed.before), to: money(changed.after) })}
        </Typography>}
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button variant="contained" onClick={() => setChanged(undefined)}>{t('confirmChange')}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}
