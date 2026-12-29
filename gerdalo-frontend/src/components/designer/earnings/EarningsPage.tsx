'use client';

import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress, Pagination, Paper, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useJobFormat } from '@/components/designer/jobs/useJobFormat';
import { earnings, type Earnings, type EarningRow, type EarningStatus, type PayoutStatus } from '@/services/earningsService';
import BankAccount from './BankAccount';
import { useMoneyError } from './useMoneyError';

const tone: Record<EarningStatus | PayoutStatus, 'neutral' | 'warning' | 'success' | 'danger'> = {
  pending: 'warning', available: 'success', settling: 'warning', paid: 'neutral', reversed: 'danger',
  transferring: 'warning', rejected: 'danger', cancelled: 'neutral',
};

function Status({ value, label }: { value: EarningStatus | PayoutStatus; label: string }) {
  const name = tone[value];
  return <Chip size="small" label={label} sx={{ color: `var(--${name})`, bgcolor: `var(--${name}-bg)`, fontWeight: 700 }} />;
}

/** "Income and withdrawal" of the studio (F-348 to F-353, F-368). */
export default function EarningsPage() {
  const t = useTranslations('studio.money');
  const format = useJobFormat();
  const problem = useMoneyError();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<Earnings>();
  const [failed, setFailed] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    earnings.get(format.locale, page, controller.signal).then(setData)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [format.locale, page, retry]);

  const reload = () => setRetry(value => value + 1);
  const toman = (value: number) => t('toman', { price: format.number(value) });
  const day = (value: string) => new Intl.DateTimeFormat(format.locale === 'fa' ? 'fa-IR' : 'en-GB', { dateStyle: 'medium', timeZone: 'Asia/Tehran' }).format(new Date(value));

  // The page is read again after every action: the team may have moved the money in between.
  async function act(task: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (caught) {
      setError(problem(caught));
    } finally {
      setBusy(false);
      setConfirm(false);
      reload();
    }
  }

  if (failed) return <Alert severity="error" action={<Button onClick={reload}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
  if (!data) return <LinearProgress aria-label={t('loading')} />;

  const { balances, debt, payout } = data;
  const open = data.payouts.find(item => item.status === 'pending' || item.status === 'transferring');
  const title = (row: EarningRow) => row.kind === 'fee' ? t('rows.fee', { number: format.number(row.job ?? 0) }) : row.name || t('rows.design');
  const product = (row: EarningRow) => {
    const found = row.product?.[format.locale] ?? row.product?.fa;
    return [found?.name, found?.color, found?.size].filter(Boolean).join(' · ');
  };

  return <Stack gap={2} sx={{ pb: 8 }}>
    <Typography variant="h5" component="h1">{t('title')}</Typography>
    {data.access_stopped && <Alert severity="warning">{t('stopped')}</Alert>}
    {balances.owed > 0 && <Alert severity="warning">{t('owed', { price: format.number(balances.owed) })}</Alert>}

    <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4, 1fr)' } }}>
      {(['pending', 'available', 'settling', 'paid'] as const).map(key => <Paper key={key} variant="outlined" sx={{ p: 2 }}>
        <Typography variant="body2" color="text.secondary">{t(`statuses.${key}`)}</Typography>
        <Typography variant="h6" data-testid={`balance-${key}`}>{toman(balances[key])}</Typography>
      </Paper>)}
    </Box>

    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack gap={1.5} alignItems="flex-start">
        <Typography variant="h6" component="h2">{t('payout.title')}</Typography>
        {payout.blocked === 'below_minimum' && payout.minimum !== null &&
          <Typography>{t('payout.remaining', { price: format.number(payout.minimum - balances.available), minimum: format.number(payout.minimum) })}</Typography>}
        {payout.blocked && !['below_minimum', 'open'].includes(payout.blocked) &&
          <Alert severity="info">{t(`errors.${payout.blocked}`)}</Alert>}
        {open && <Alert severity="info" sx={{ width: '100%' }}>
          {t(`payout.open.${open.status === 'pending' ? 'pending' : 'transferring'}`, { price: format.number(open.amount) })}
        </Alert>}
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button variant="contained" disabled={busy || payout.blocked !== null} onClick={() => setConfirm(true)}>{t('payout.request')}</Button>
          {open?.status === 'pending' && <Button variant="outlined" disabled={busy}
            onClick={() => act(() => earnings.cancel(format.locale, open.id))}>{t('payout.cancel')}</Button>}
        </Stack>
      </Stack>
    </Paper>
    <Dialog open={confirm} onClose={() => { if (!busy) setConfirm(false); }}>
      <DialogTitle>{t('payout.confirmTitle')}</DialogTitle>
      <DialogContent>
        <Typography>{t('payout.confirm', { price: format.number(balances.available) })}</Typography>
        <Typography>{t('bank.iban')} <bdi dir="ltr">•••• {data.bank?.iban}</bdi></Typography>
      </DialogContent>
      <DialogActions sx={{ px: 3, pb: 2 }}>
        <Button disabled={busy} onClick={() => setConfirm(false)}>{t('close')}</Button>
        <Button variant="contained" disabled={busy} onClick={() => act(() => earnings.request(format.locale, balances.available))}>{t('payout.send')}</Button>
      </DialogActions>
    </Dialog>

    {debt && <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack gap={0.5}>
        <Typography variant="h6" component="h2">{t('debt.title')}</Typography>
        <Typography>{t('debt.initial', { price: format.number(debt.initial) })}</Typography>
        <Typography>{t('debt.deducted', { price: format.number(debt.deducted) })}</Typography>
        {debt.waived > 0 && <Typography>{t('debt.waived', { price: format.number(debt.waived) })}</Typography>}
        <Typography fontWeight={700}>{t('debt.remaining', { price: format.number(debt.remaining) })}</Typography>
      </Stack>
    </Paper>}

    <BankAccount data={data} changed={reload} />

    <Typography variant="h6" component="h2">{t('rows.title')}</Typography>
    {!data.rows.data.length && <Alert severity="info">{t('rows.empty')}</Alert>}
    <Stack component="ul" gap={1.5} sx={{ listStyle: 'none', m: 0, p: 0 }}>
      {data.rows.data.map(row => <Paper component="li" key={row.id} variant="outlined" sx={{ p: 2 }}>
        <Stack gap={0.5} sx={{ overflowWrap: 'anywhere' }}>
          <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
            <Typography fontWeight={700}>{title(row)}</Typography>
            <Status value={row.status} label={t(`statuses.${row.status}`)} />
          </Stack>
          <Typography variant="body2" color="text.secondary">
            {[day(row.at), t('rows.order', { number: format.number(row.order) }), product(row),
              row.kind === 'sale' ? t('rows.quantity', { count: format.number(row.quantity) }) : ''].filter(Boolean).join(' · ')}
          </Typography>
          {row.shown !== null && <Typography variant="body2">{t('rows.shown', { price: format.number(row.shown) })}</Typography>}
          <Typography>{t(row.kind === 'fee' ? 'rows.wage' : 'rows.net', { price: format.number(row.share) })}</Typography>
          {row.debt > 0 && <Typography variant="body2">{t('rows.debt', { price: format.number(row.debt), rest: format.number(row.share - row.debt) })}</Typography>}
          {row.hold && <Alert severity="warning">{row.hold === 'copyright' ? t('rows.copyright', { reason: row.hold_reason ?? '' }) : t('rows.review')}</Alert>}
        </Stack>
      </Paper>)}
    </Stack>
    {data.rows.last_page > 1 && <Pagination count={data.rows.last_page} page={data.rows.current_page} onChange={(_, value) => { setData(undefined); setPage(value); }} />}

    {data.payouts.length > 0 && <>
      <Typography variant="h6" component="h2">{t('history.title')}</Typography>
      {data.payouts.map(item => <Paper key={item.id} variant="outlined" sx={{ p: 2 }}>
        <Stack gap={0.5} sx={{ overflowWrap: 'anywhere' }}>
          <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
            <Typography fontWeight={700}>{toman(item.amount)}</Typography>
            <Status value={item.status} label={t(`history.${item.status}`)} />
          </Stack>
          <Typography variant="body2" color="text.secondary">{day(item.at)} · {t('bank.iban')} <bdi dir="ltr">•••• {item.iban}</bdi></Typography>
          {item.status === 'paid' && item.date && <Typography variant="body2">{t('history.transfer', { date: day(item.date), tracking: item.tracking ?? '' })}</Typography>}
          {item.reason && <Typography variant="body2">{t('history.reason', { reason: item.reason })}</Typography>}
        </Stack>
      </Paper>)}
    </>}

    {data.adjustments.length > 0 && <>
      <Typography variant="h6" component="h2">{t('adjustments.title')}</Typography>
      {data.adjustments.map(item => <Paper key={item.id} variant="outlined" sx={{ p: 2 }}>
        <Typography>{t(`adjustments.${item.type}`)} · <bdi dir="ltr">{format.number(item.amount)}</bdi> · {day(item.at)}</Typography>
        {item.reason && <Typography variant="body2" color="text.secondary">{t('history.reason', { reason: item.reason })}</Typography>}
      </Paper>)}
    </>}
  </Stack>;
}
