'use client';

import { Alert, Box, Button, Chip, Divider, Paper, Stack, Step, StepLabel, Stepper, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Fragment, useEffect, useState, type ReactNode } from 'react';
import { locationName, type AddressProvince } from '@/components/website/account/addresses/addressTypes';
import { day, hour } from '@/components/website/checkout/parts';
import DesignStep from '@/components/website/design/DesignStep';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { productImageUrl } from '@/lib/product-format';
import { withLocalePrefix } from '@/lib/redirects';
import { accountOrders, revisionProblem, type OrderLine, type OrderPage } from '@/services/accountOrdersService';
import CancelDialog from './CancelDialog';
import ReorderButton from './ReorderButton';
import { useOrderFormat } from './useOrderFormat';

const POST_TRACKING = 'https://tracking.post.ir/';

/** One order from top to bottom in the order of F-308. */
export default function AccountOrder({ id }: { id: number }) {
  const t = useTranslations('common.accountOrders');
  const shipping = useTranslations('common.checkoutShipping');
  const packText = useTranslations('common.designPacks');
  const format = useOrderFormat();
  const { locale, money } = format;
  const { user, loading } = useAuth();
  const [order, setOrder] = useState<OrderPage>();
  const [failed, setFailed] = useState<'load' | 'missing'>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ severity: 'success' | 'warning' | 'error'; text: string }>();
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);

  // Sent from the editor, which leaves this page to say so.
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('sent') === '1') setMessage({ severity: 'success', text: t('revisionSent') });
  }, [t]);

  useEffect(() => {
    if (loading || !user) return;
    const abort = new AbortController();
    setFailed(undefined);
    accountOrders.show(locale, id, abort.signal).then(setOrder).catch(error => {
      if (!abort.signal.aborted) setFailed(error instanceof ApiError && error.status === 404 ? 'missing' : 'load');
    });
    return () => abort.abort();
  }, [loading, user, locale, id, retry]);

  const reload = () => setRetry(value => value + 1);

  async function run(action: () => Promise<unknown>, done: string, problem: (error: unknown) => string = () => t('actionError')) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      setMessage({ severity: 'success', text: done });
    } catch (error) {
      setMessage({ severity: 'error', text: problem(error) });
    } finally {
      setBusy(false);
      reload();
    }
  }

  const frame = (children: ReactNode) => <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>{children}</Paper>;
  if (!loading && !user) return frame(<Alert severity="error">{t('error')}</Alert>);
  if (failed === 'missing') return frame(<Alert severity="error">{t('missing')}</Alert>);
  if (failed) return frame(<Alert severity="error" action={<Button onClick={reload}>{t('retry')}</Button>}>{t('error')}</Alert>);
  if (!order) return frame(<Typography role="status">{t('loading')}</Typography>);

  const { delivery, amounts, address } = order;
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const editable = order.status === 'needs_revision' ? order.lines.filter(line => line.project) : [];
  const editor = (line: OrderLine) => withLocalePrefix('/editor/', locale) + `?project=${line.project}&order=${order.id}`;
  const comma = locale === 'fa' ? '، ' : ', ';
  const time = delivery.kind === 'courier' && delivery.date
    ? `${day(delivery.date, locale, true)}${comma}${shipping('slot', { from: hour(delivery.slot?.from ?? '', locale), to: hour(delivery.slot?.to ?? '', locale) })}`
    : delivery.from && delivery.to
      ? delivery.from === delivery.to ? shipping('rangeOne', { from: day(delivery.from, locale) })
        : shipping('range', { from: day(delivery.from, locale), to: day(delivery.to, locale) })
      : '—';
  const reached = order.steps.reduce((last, step, index) => step.at ? index : last, -1);
  const stopped = ['cancelled', 'refund_due', 'refunded'].includes(order.status);

  const section = (title: string, children: ReactNode) => <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
    <Stack spacing={1.5}><Typography component="h2" variant="h6" fontWeight={700}>{title}</Typography>{children}</Stack>
  </Paper>;
  const row = (label: string, value: ReactNode, strong = false) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography variant="body2" color={strong ? 'text.primary' : 'text.secondary'} fontWeight={strong ? 700 : 400}>{label}</Typography>
    <Typography variant="body2" fontWeight={strong ? 700 : 400} sx={{ overflowWrap: 'anywhere', textAlign: 'end' }}>{value}</Typography>
  </Stack>;
  const cancelButton = order.cancel && <Button variant="outlined" color="error" disabled={busy} onClick={() => setCancelling(true)}>{t('cancelOrder')}</Button>;

  // The one main button of the status, with what else the status allows (F-305).
  const actions = () => {
    switch (order.status) {
      case 'pending_payment': return <><Button component={Link} href={`/checkout/result?order=${order.id}`} variant="contained">{t('payAgain')}</Button>{cancelButton}</>;
      case 'checking_payment':
      case 'finance_review': return <Button component={Link} href={`/checkout/result?order=${order.id}`} variant="contained">{t('view')}</Button>;
      case 'needs_revision': return <>
        {editable.length === 1 && <Button variant="contained" href={editor(editable[0])}>{t('fixDesign')}</Button>}
        {editable.length > 0 && <Button variant="outlined" disabled={busy} onClick={() => void run(
          () => accountOrders.revision(locale, order.id), t('revisionSent'), error => t(`revisionProblems.${revisionProblem(error)}`))}>
          {t('sendRevision')}
        </Button>}
        {cancelButton}
      </>;
      case 'preparing': return <Button component={Link} href={`/contact?order=${order.id}`} variant="contained">{t('contact')}</Button>;
      case 'shipped': return <>
        <Button variant="contained" disabled={busy} onClick={() => void run(() => accountOrders.delivery(locale, order.id, true), t('deliveryRecorded'))}>
          {order.delivery_question ? t('arrivedYes') : t('received')}
        </Button>
        {order.delivery_question && <Button variant="outlined" disabled={busy}
          onClick={() => void run(() => accountOrders.delivery(locale, order.id, false), t('notReceivedSent'))}>{t('arrivedNo')}</Button>}
      </>;
      case 'delivered': return <>
        <ReorderButton order={order.id} />
        <Button component={Link} href={`/contact?order=${order.id}`} variant="outlined">{t('report')}</Button>
      </>;
      case 'cancelled':
      case 'refund_due':
      case 'refunded': return <ReorderButton order={order.id} />;
      default: return cancelButton;
    }
  };

  return <Stack spacing={2}>
    <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
      <Stack spacing={1.5}>
        <Button component={Link} href="/account/orders" variant="text" size="small" sx={{ alignSelf: 'flex-start' }}>{t('backToList')}</Button>
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
          <Typography component="h1" variant="h5" fontWeight={800}>{t('orderNumber', { number: format.number(order.id) })}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {order.pack && <Chip label={packText('custom')} />}
            <Chip variant="outlined" label={t(`statuses.${order.status}`)} />
          </Stack>
        </Stack>
        <Typography variant="body2" color="text.secondary">{format.date(order.created_at, true)}</Typography>
        {message && <Alert severity={message.severity}>{message.text}</Alert>}
        {order.design && <DesignStep order={order.id} design={order.design} onSaved={reload} />}
        {order.revision && <Alert severity="warning">
          <Typography variant="body2" fontWeight={700}>{t('revisionReason', { reason: order.revision.reason })}</Typography>
          <Typography variant="body2">{editable.length ? t('revisionHow') : t('revisionContact')}</Typography>
          {order.revision.deadline && <Typography variant="body2">{t('revisionDeadline', { date: format.date(order.revision.deadline) })}</Typography>}
        </Alert>}
        {order.status === 'preparing' && <Typography variant="body2">{t('preparingNote')}</Typography>}
        {order.delivery_question && <Typography fontWeight={700}>{t('arrivedQuestion')}</Typography>}
        {order.not_received && <Alert severity="info">{t('notReceivedSent')}</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap" alignItems="flex-start">{actions()}</Stack>
      </Stack>
    </Paper>

    {order.steps.length > 0 && !stopped && section(t('progress'), <Stepper orientation="vertical" activeStep={-1}>
      {order.steps.map((step, index) => <Step key={step.key} completed={index <= reached}>
        <StepLabel optional={step.at && index <= reached ? <Typography variant="caption">{format.date(step.at, true)}</Typography> : undefined}>
          {t(`statuses.${step.key}`)}
        </StepLabel>
      </Step>)}
    </Stepper>)}

    {order.refund && section(t('refundTitle'), <>
      <Alert severity={order.refund.status === 'refunded' ? 'success' : 'info'}>{t(`statuses.${order.refund.status}`)}</Alert>
      {row(t('paidAmount'), money(order.refund.paid))}
      {order.refund.fee > 0 && row(t('cancelFee'), money(order.refund.fee))}
      {row(t('refundAmount'), money(order.refund.amount), true)}
      {order.refund.date && row(t('refundDate'), day(order.refund.date, locale))}
      {order.refund.reference && row(t('refundReference'), <bdi>{order.refund.reference}</bdi>)}
    </>)}

    {section(t('deliveryTitle'), <>
      {row(t('method'), delivery.name)}
      {row(t('deliveryTime'), time)}
      {!stopped && delivery.slot_full && <Alert severity="warning">{t('slotFull')}</Alert>}
      {!stopped && !delivery.slot_full && delivery.rescheduled && <Alert severity="info">{t('rescheduled')}</Alert>}
      {order.tracking && <>
        {row(t('trackingCode'), <bdi>{order.tracking}</bdi>)}
        <Stack direction="row" gap={1} flexWrap="wrap">
          <Button size="small" variant="outlined" onClick={() => void navigator.clipboard.writeText(order.tracking!).then(() => setCopied(true))}>
            {copied ? t('copied') : t('copy')}
          </Button>
          {delivery.kind === 'post' && <Button size="small" variant="outlined" href={POST_TRACKING} target="_blank" rel="noopener noreferrer">{t('track')}</Button>}
        </Stack>
      </>}
    </>)}

    {section(t('goods'), <>
      {order.lines.map((line, index) => <Stack key={line.id} spacing={1}>
        {index > 0 && <Divider />}
        <Stack direction="row" gap={2} alignItems="flex-start">
          <Box sx={{ width: 64, height: 64, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
            {productImageUrl(line.image, api) && <Box component="img" src={productImageUrl(line.image, api)!} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
          </Box>
          <Box sx={{ minWidth: 0, flex: 1 }}>
            <Typography fontWeight={700}>{line.name}</Typography>
            <Typography variant="body2" color="text.secondary">
              {[line.color, line.size, line.model, t('quantity', { count: format.count(line.quantity) })].filter(Boolean).join(comma)}
            </Typography>
            <Typography variant="body2">{money(line.total)}</Typography>
          </Box>
        </Stack>
        {line.previews.length > 0 && <Stack direction="row" gap={1} flexWrap="wrap">
          {line.previews.map(page => <Preview key={`${line.id}-${page.page}-${retry}`} order={order.id} line={line.id} page={page.page}
            alt={t('preview', { name: page.name })} />)}
        </Stack>}
        {editable.length > 1 && line.project && <Button size="small" variant="outlined" href={editor(line)} sx={{ alignSelf: 'flex-start' }}>{t('fixDesign')}</Button>}
      </Stack>)}
    </>)}

    {section(t('receiver'), <>
      {row(t('name'), <>{order.recipient.name} <bdi>{order.recipient.phone}</bdi></>)}
      {row(t('address'), [
        address.province && locationName(address.province as unknown as AddressProvince, locale),
        address.city && locationName(address.city as unknown as AddressProvince, locale),
        address.line, address.plate && t('plate', { value: address.plate }), address.unit && t('unit', { value: address.unit }),
        address.postal_code && t('postalCode', { value: address.postal_code }),
      ].filter(Boolean).join(comma))}
    </>)}

    {section(t('amountTitle'), <>
      {row(t('goods'), money(amounts.original))}
      {amounts.product_discount > 0 && row(t('productDiscount'), `−${money(amounts.product_discount)}`)}
      {amounts.code_discount > 0 && row(t('codeDiscount', { code: amounts.code ?? '' }), `−${money(amounts.code_discount)}`)}
      {order.packs.map((pack, index) => <Fragment key={index}>
        {row(pack.name, money(pack.price))}
        {pack.urgent_fee > 0 && row(packText('urgent'), money(pack.urgent_fee))}
      </Fragment>)}
      {row(t('shippingCost'), money(amounts.shipping))}
      <Divider />
      {row(t('payable'), money(amounts.payable), true)}
    </>)}

    {section(t('tabs.payments'), !order.payments.length ? <Typography variant="body2" color="text.secondary">{t('empty.payments')}</Typography> : <>
      {order.payments.map((payment, index) => <Stack key={payment.id} spacing={0.5}>
        {index > 0 && <Divider />}
        {row(t(`results.${payment.result}`), money(payment.amount), true)}
        {row(t('transaction'), <bdi>{payment.reference ?? format.number(payment.id)}</bdi>)}
        {payment.tracking && row(t('trackingNumber'), <bdi>{payment.tracking}</bdi>)}
        <Typography variant="caption" color="text.secondary">{format.date(payment.at, true)} · {payment.gateway}</Typography>
      </Stack>)}
    </>)}

    {cancelling && order.cancel && <CancelDialog order={order} onClose={() => setCancelling(false)} onDone={problem => {
      setCancelling(false);
      setMessage(problem ? { severity: 'warning', text: t(problem === 'fee' ? 'feeChanged' : 'orderChanged') } : { severity: 'success', text: t('cancelDone') });
      reload();
    }} />}
  </Stack>;
}

/** The buyer's own design as it was ordered; a private picture fetched with the signed-in token. */
function Preview({ order, line, page, alt }: { order: number; line: number; page: number; alt: string }) {
  const { locale } = useOrderFormat();
  const [source, setSource] = useState('');

  useEffect(() => {
    const abort = new AbortController();
    let url = '';
    accountOrders.preview(locale, order, line, page, abort.signal).then(value => {
      url = value;
      if (abort.signal.aborted) URL.revokeObjectURL(value);
      else setSource(value);
    }).catch(() => undefined);
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [locale, order, line, page]);

  return source ? <Box component="img" src={source} alt={alt}
    sx={{ width: 140, height: 140, objectFit: 'contain', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }} /> : null;
}
