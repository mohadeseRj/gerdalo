'use client';

import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { useMoney } from '@/components/website/cart/parts';
import type { CheckoutCode } from '@/services/cartService';
import { card } from './parts';

type Props = {
  code: CheckoutCode | null;
  busy: boolean;
  /** Message key of the last refused code. */
  error: string;
  apply: (code: string) => void;
  remove: () => void;
  clearError: () => void;
};

/** One code per order; it takes effect as soon as it is accepted (F-256). */
export default function DiscountCodeField({ code, busy, error, apply, remove, clearError }: Props) {
  const t = useTranslations('common.checkoutPayment');
  const money = useMoney();
  const [value, setValue] = useState('');

  function submit(event: FormEvent) {
    event.preventDefault();
    if (value.trim()) apply(value.trim());
  }

  return <Paper component="section" sx={card} aria-labelledby="payment-code">
    <Stack gap={2}>
      <Typography id="payment-code" component="h2" variant="h6" fontWeight={800}>{t('codeTitle')}</Typography>
      {code ? <>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography fontWeight={800}><bdi>{code.code}</bdi></Typography>
            {!code.problem && <Typography variant="body2">{t('codeApplied', { amount: money(code.discount) })}</Typography>}
          </Box>
          <Button color="error" variant="text" disabled={busy} onClick={() => { setValue(''); remove(); }}>{t('codeRemove')}</Button>
        </Stack>
        {code.problem && <Alert severity="warning">{t(code.problem)}</Alert>}
      </> : <Stack component="form" noValidate onSubmit={submit} direction="row" gap={1} alignItems="flex-start">
        <TextField fullWidth label={t('codeLabel')} value={value} disabled={busy} error={!!error} helperText={error ? t(error) : undefined}
          onChange={event => { setValue(event.target.value); clearError(); }} slotProps={{ htmlInput: { maxLength: 40, autoCapitalize: 'characters' } }} />
        <Button type="submit" variant="outlined" disabled={busy || !value.trim()} sx={{ minHeight: 56, flexShrink: 0 }}>{t('codeApply')}</Button>
      </Stack>}
    </Stack>
  </Paper>;
}
