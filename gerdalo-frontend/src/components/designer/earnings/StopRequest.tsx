'use client';

import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { earnings } from '@/services/earningsService';
import { formatMarketplaceDate } from '@/lib/marketplace-format';

/** "Ask to stop selling" on the designer's profile (F-370). */
export default function StopRequest() {
  const t = useTranslations('studio.money.stop');
  const locale = useLocale();
  const [asked, setAsked] = useState<string | null>();
  const [note, setNote] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    earnings.stopState(locale).then(result => setAsked(result.requested_at)).catch(() => setFailed(true));
  }, [locale]);

  async function send() {
    setBusy(true);
    setFailed(false);
    try {
      setAsked((await earnings.stop(locale, note.trim())).requested_at);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return <Stack gap={1.5} alignItems="flex-start">
    <Typography variant="h6" component="h2">{t('title')}</Typography>
    <Typography variant="body2" color="text.secondary">{t('effect')}</Typography>
    {failed && <Alert severity="error">{t('error')}</Alert>}
    {asked && <Alert severity="info">{t('asked', { date: formatMarketplaceDate(asked, locale === 'fa' ? 'fa-IR' : 'en-GB') })}</Alert>}
    {asked === null && !open && <Button variant="outlined" onClick={() => setOpen(true)}>{t('button')}</Button>}
    {asked === null && open && <>
      <TextField fullWidth multiline minRows={2} label={t('note')} value={note} onChange={event => setNote(event.target.value)} inputProps={{ maxLength: 1000 }} />
      <Stack direction="row" gap={1}>
        <Button variant="contained" color="error" disabled={busy} onClick={send}>{t('send')}</Button>
        <Button disabled={busy} onClick={() => setOpen(false)}>{t('close')}</Button>
      </Stack>
    </>}
  </Stack>;
}
