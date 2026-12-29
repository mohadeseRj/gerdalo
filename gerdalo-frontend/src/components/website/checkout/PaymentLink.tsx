'use client';

import { CheckCircle, Error as ErrorIcon, HourglassTop } from '@mui/icons-material';
import { Alert, Box, Button, FormControl, FormControlLabel, FormLabel, LinearProgress, Paper, Radio, RadioGroup, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useMoney, useNow } from '@/components/website/cart/parts';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { clock } from '@/services/cartService';
import { payLinkService, type PayLink } from '@/services/payLinkService';
import { card } from './parts';

/** The page of a manual order's payment link; the buyer needs no account (D-13). */
export default function PaymentLink({ token }: { token: string }) {
  const t = useTranslations('common.paymentLink');
  const packText = useTranslations('common.designPacks');
  const locale = useLocale();
  const money = useMoney();
  const [link, setLink] = useState<PayLink>();
  const [failed, setFailed] = useState<'load' | 'missing'>();
  const [chosen, setChosen] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [payFailed, setPayFailed] = useState(false);
  const [skew, setSkew] = useState(0);
  const turn = useRef(0);
  const payable = link?.state === 'ready' || link?.state === 'failed' || link?.state === 'open';
  const now = useNow(payable, skew);
  const left = link ? Date.parse(link.expires_at) - now : 0;

  const load = useCallback(async () => {
    const mine = ++turn.current;
    try {
      const next = await payLinkService.show(token, locale);
      if (mine !== turn.current) return;
      setLink(next);
      setSkew(Date.parse(next.now) - Date.now());
      setFailed(undefined);
    } catch (reason) {
      if (mine === turn.current) setFailed(reason instanceof ApiError && reason.status === 404 ? 'missing' : 'load');
    }
  }, [token, locale]);

  useEffect(() => { void load(); }, [load]);
  // The result is looked for until it is definite.
  useEffect(() => {
    if (link?.state !== 'unknown' && link?.state !== 'open') return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [link?.state, load]);
  useEffect(() => { if (payable && left <= 0) void load(); }, [payable, left <= 0, load]); // eslint-disable-line react-hooks/exhaustive-deps
  // Coming back from the bank page with the browser's back button must not leave the button locked.
  useEffect(() => {
    const back = (event: PageTransitionEvent) => { if (event.persisted) { setBusy(false); void load(); } };
    window.addEventListener('pageshow', back);
    return () => window.removeEventListener('pageshow', back);
  }, [load]);

  const gateways = link?.gateways ?? [];
  const gateway = gateways.some(item => item.key === chosen) ? chosen : gateways.length === 1 ? gateways[0].key : undefined;

  async function pay() {
    setBusy(true);
    setPayFailed(false);
    try {
      const { url } = await payLinkService.pay(token, locale, gateway);
      if (url) {
        window.location.assign(url);
        return;
      }
    } catch (reason) {
      // An ended time is shown by the state itself.
      if (!(reason instanceof ApiError) || reason.code !== 'expired') setPayFailed(true);
    }
    await load();
    setBusy(false);
  }

  const content = () => {
    if (failed === 'missing') return <Alert severity="error">{t('missing')}</Alert>;
    if (!link) return failed
      ? <Alert severity="error" action={<Button onClick={() => void load()}>{t('retry')}</Button>}>{t('loadError')}</Alert>
      : <LinearProgress aria-label={t('title')} />;

    const Icon = link.state === 'paid' ? CheckCircle : link.state === 'unknown' ? HourglassTop
      : link.state === 'ready' || link.state === 'open' ? null : ErrorIcon;
    const color = link.state === 'paid' ? 'success.main' : link.state === 'unknown' || link.state === 'mismatch' ? 'warning.main' : 'error.main';
    const number = new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US');

    return <Paper sx={card}>
      <Stack gap={2}>
        <Stack alignItems="center" gap={1} textAlign="center">
          {Icon && <Icon sx={{ fontSize: 48, color }} aria-hidden />}
          <Typography component="h1" variant="h5" fontWeight={800} role="status">{t(`${link.state}Title`)}</Typography>
          {(link.state === 'unknown' || link.state === 'mismatch' || link.state === 'refund' || link.state === 'expired') &&
            <Typography color="text.secondary">{t(`${link.state}Body`)}</Typography>}
        </Stack>
        <Stack gap={1.5} component="ul" sx={{ listStyle: 'none', p: 0, m: 0 }}>
          {link.items.map((item, index) => <Stack key={index} component="li" direction="row" gap={1.5} alignItems="center">
            {item.image && <Box component="img" src={item.image} alt="" sx={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 'var(--radius-md)' }} />}
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{item.name}</Typography>
              <Typography variant="body2" color="text.secondary">
                {[item.color, item.size, t('quantity', { count: number.format(item.quantity) })].filter(Boolean).join(locale === 'fa' ? '، ' : ', ')}
              </Typography>
            </Box>
            <Typography fontWeight={700}>{money(item.total)}</Typography>
          </Stack>)}
        </Stack>
        {link.packs?.map((pack, index) => <Stack key={index} direction="row" justifyContent="space-between" gap={2}>
          <Typography color="text.secondary">{[pack.name, pack.urgent_fee ? packText('urgentOrder') : ''].filter(Boolean).join(' · ')}</Typography>
          <Typography>{money(pack.price + pack.urgent_fee)}</Typography>
        </Stack>)}
        <Stack direction="row" justifyContent="space-between" gap={2}>
          <Typography color="text.secondary">{t('shipping')}</Typography>
          <Typography>{money(link.shipping)}</Typography>
        </Stack>
        <Stack direction="row" justifyContent="space-between" gap={2}>
          <Typography fontWeight={800}>{t('amount')}</Typography>
          <Typography fontWeight={800}>{money(link.total)}</Typography>
        </Stack>
        {!!link.packs?.length && payable && <Alert severity="warning">{packText('noCancel')}</Alert>}
        {!!link.packs?.length && link.state === 'paid' && <Alert severity="info"
          action={<Button component={Link} href="/account/design-requests">{packText('completeContact')}</Button>}>{packText('linkContact')}</Alert>}
        {payable && <Alert severity="info" icon={<HourglassTop />}>{t('timeLeft', { time: clock(left, locale) })}</Alert>}
        {payFailed && <Alert severity="error">{t('payError')}</Alert>}
        {(link.state === 'ready' || link.state === 'failed') && <>
          {gateways.length > 1 && <FormControl disabled={busy}>
            <FormLabel id="link-gateway">{t('gatewayTitle')}</FormLabel>
            <RadioGroup aria-labelledby="link-gateway" value={gateway ?? ''} onChange={event => setChosen(event.target.value)}>
              {gateways.map(item => <FormControlLabel key={item.key} value={item.key} control={<Radio />} label={item.name} />)}
            </RadioGroup>
          </FormControl>}
          {!gateways.length && <Alert severity="warning">{t('noGateway')}</Alert>}
        </>}
        {payable && <>
          <Button variant="contained" size="large" fullWidth sx={{ minHeight: 48 }} onClick={() => void pay()}
            disabled={busy || (link.state !== 'open' && !gateway)}>
            {t(link.state === 'failed' ? 'retryPay' : link.state === 'open' ? 'continuePay' : 'pay')}
          </Button>
          <Typography variant="body2" color="text.secondary">
            {t.rich('terms', { link: chunks => <Link href="/terms" style={{ textDecoration: 'underline' }}>{chunks}</Link> })}
          </Typography>
        </>}
      </Stack>
    </Paper>;
  };

  return <Section sx={{ py: { xs: 3, md: 5 } }}>
    <Box sx={{ maxWidth: 560, mx: 'auto' }}>{content()}</Box>
  </Section>;
}
