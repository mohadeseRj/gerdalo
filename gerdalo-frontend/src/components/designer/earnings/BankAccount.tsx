'use client';

import { InputAdornment, Alert, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api-client';
import { iranianIban, normalizeDigits } from '@/lib/marketplace-format';
import { earnings, type Earnings } from '@/services/earningsService';
import { useMoneyError } from './useMoneyError';

/** The account withdrawals go to; a change needs an SMS code and the team's approval (F-352). */
export default function BankAccount({ data, changed }: { data: Earnings; changed: () => void }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('studio.money');
  const locale = useLocale();
  const problem = useMoneyError();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  const [demoCode, setDemoCode] = useState<string>();
  const [fields, setFields] = useState({ iban: '', card: '', holder: '', code: '' });
  const set = (key: keyof typeof fields) => (event: { target: { value: string } }) =>
    setFields(value => ({ ...value, [key]: event.target.value }));

  async function act(task: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await task();
    } catch (caught) {
      const field = caught instanceof ApiError ? caught.errors?.iban?.[0] : undefined;
      setError(field === 'iban_invalid' ? t('errors.iban_invalid') : field === 'iban_duplicate' ? t('errors.iban_duplicate')
        : field === 'iban_same' ? t('errors.iban_same') : problem(caught));
    } finally {
      setBusy(false);
    }
  }

  const code = () => act(async () => { setDemoCode((await earnings.code(locale)).demo_code); setSent(true); });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    void act(async () => {
      await earnings.bank(locale, {
        iban: fields.iban, holder: fields.holder, code: normalizeDigits(fields.code).trim(),
        card: normalizeDigits(fields.card).replace(/\D/g, ''),
      });
      setOpen(false);
      setSent(false);
      setFields({ iban: '', card: '', holder: '', code: '' });
      changed();
    });
  };

  return <Paper variant="outlined" sx={{ p: 2 }}>
    <Stack gap={1.5}>
      <Typography variant="h6" component="h2">{t('bank.title')}</Typography>
      {data.bank
        ? <Typography sx={{ overflowWrap: 'anywhere' }}>{t('bank.current', { holder: data.bank.holder })}
          <br />{t('bank.iban')} <bdi dir="ltr">•••• {data.bank.iban}</bdi> · {t('bank.card')} <bdi dir="ltr">•••• {data.bank.card}</bdi></Typography>
        : <Typography color="text.secondary">{t('bank.none')}</Typography>}
      {data.bank_change && <Alert severity="info">{t('bank.waiting', { iban: data.bank_change.iban })}</Alert>}
      {data.bank_rejected && <Alert severity="error">{t('bank.rejected', { reason: data.bank_rejected })}</Alert>}
      {!data.bank_change && !open && <Button variant="outlined" sx={{ alignSelf: 'flex-start' }} onClick={() => setOpen(true)}>{t('bank.change')}</Button>}
      {!data.bank_change && open && <Stack component="form" gap={1.5} onSubmit={submit}>
        <Typography variant="body2" color="text.secondary">{t('bank.effect')}</Typography>
        <TextField required label={t('bank.iban')} value={fields.iban.slice(2)}
          onChange={event => setFields(value => ({ ...value, iban: iranianIban(event.target.value) }))}
          slotProps={{
            input: { dir: 'ltr', startAdornment: <InputAdornment position="start">{interfaceText("ibanPrefix")}</InputAdornment> },
            htmlInput: { dir: 'ltr', inputMode: 'numeric' },
          }} />
        <TextField required label={t('bank.card')} value={fields.card} onChange={set('card')} inputProps={{ dir: 'ltr', inputMode: 'numeric', maxLength: 19 }} />
        <TextField required label={t('bank.holder')} value={fields.holder} onChange={set('holder')} inputProps={{ maxLength: 200 }} />
        {sent && <>
          <Alert severity={demoCode ? 'info' : 'success'}>{demoCode ? t('bank.demoCode', { code: demoCode }) : t('bank.codeSent')}</Alert>
          <TextField required label={t('bank.code')} value={fields.code} onChange={set('code')} inputProps={{ dir: 'ltr', inputMode: 'numeric', maxLength: 10 }} />
        </>}
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" gap={1} flexWrap="wrap">
          {sent && <Button type="submit" variant="contained" disabled={busy}>{t('bank.submit')}</Button>}
          <Button variant={sent ? 'text' : 'contained'} disabled={busy} onClick={code}>{sent ? t('bank.resend') : t('bank.send')}</Button>
          <Button disabled={busy} onClick={() => { setOpen(false); setError(''); }}>{t('close')}</Button>
        </Stack>
      </Stack>}
    </Stack>
  </Paper>;
}
