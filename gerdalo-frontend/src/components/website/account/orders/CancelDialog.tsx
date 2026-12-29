'use client';

import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Radio, RadioGroup, Stack, TextField, Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { accountOrders, cancelReasons, type OrderPage } from '@/services/accountOrdersService';
import { useOrderFormat } from './useOrderFormat';

/** The reason, the fee and what comes back are all seen before the order is given up (F-313). */
export default function CancelDialog({ order, onClose, onDone }: {
  order: OrderPage; onClose: () => void; onDone: (problem?: 'changed' | 'fee') => void;
}) {
  const t = useTranslations('common.accountOrders');
  const format = useOrderFormat();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const money = order.cancel!;
  const row = (label: string, value: number) => <Stack direction="row" justifyContent="space-between" gap={2}>
    <Typography variant="body2" color="text.secondary">{label}</Typography>
    <Typography variant="body2" fontWeight={700}>{format.money(value)}</Typography>
  </Stack>;

  async function send() {
    setBusy(true);
    setFailed(false);
    try {
      await accountOrders.cancel(format.locale, order.id, { reason, note: note.trim() || undefined, fee: money.fee });
      onDone();
    } catch (error) {
      const code = error instanceof ApiError ? error.code : undefined;
      // The order or the fee changed meanwhile: the page shows the new state before anything else.
      if (code === 'fee_changed') onDone('fee');
      else if (code === 'order_changed' || code === 'payment_checking' || code === 'pack') onDone('changed');
      else { setFailed(true); setBusy(false); }
    }
  }

  return <Dialog open onClose={() => { if (!busy) onClose(); }} fullWidth maxWidth="xs">
    <DialogTitle>{t('cancelTitle', { number: format.number(order.id) })}</DialogTitle>
    <DialogContent>
      <Stack spacing={2}>
        <Typography variant="body2">{t('cancelWhole')}</Typography>
        <RadioGroup aria-label={t('cancelReason')} value={reason} onChange={event => setReason(event.target.value)}>
          {cancelReasons.map(item => <FormControlLabel key={item} value={item} control={<Radio />} label={t(`reasons.${item}`)} />)}
        </RadioGroup>
        {reason === 'other' && <TextField autoFocus required multiline minRows={2} label={t('cancelNote')} value={note}
          onChange={event => setNote(event.target.value)} slotProps={{ htmlInput: { maxLength: 500 } }} />}
        {money.paid > 0 ? <Stack spacing={0.5}>
          {row(t('paidAmount'), money.paid)}
          {row(t('cancelFee'), money.fee)}
          {row(t('refundAmount'), money.refund)}
        </Stack> : <Alert severity="info">{t('cancelUnpaid')}</Alert>}
        {failed && <Alert severity="error">{t('actionError')}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions sx={{ px: 3, pb: 2 }}>
      <Button variant="text" disabled={busy} onClick={onClose}>{t('keepOrder')}</Button>
      <Button variant="contained" color="error" disabled={busy || !reason || (reason === 'other' && !note.trim())}
        onClick={() => void send()}>{t('cancelConfirm')}</Button>
    </DialogActions>
  </Dialog>;
}
