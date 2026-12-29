'use client';

import { Alert, Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { ApiError } from '@/lib/api-client';
import { designPacks, messengers, type Contact, type Design } from '@/services/designPackService';

type Field = keyof Contact;

const mobile = (value: string) => value.replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit))).replace(/[\s-]/g, '');

/** "How should we reach you about your design?" after the pack was paid (F-281 to F-283). */
export default function DesignContactForm({ order, design, onSaved }: { order: number; design: Design; onSaved: (design: Design) => void }) {
  const t = useTranslations('common.designPacks');
  const locale = useLocale();
  const [form, setForm] = useState({ phone: design.phone, messenger: '', handle: '' });
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [failed, setFailed] = useState<'saveError' | 'already' | 'closed'>();
  const [busy, setBusy] = useState(false);
  const set = (field: Field, value: string) => { setForm(previous => ({ ...previous, [field]: value })); setErrors(previous => ({ ...previous, [field]: undefined })); };

  async function submit(event: FormEvent) {
    event.preventDefault();
    const phone = mobile(form.phone);
    const found: Partial<Record<Field, string>> = {
      phone: !phone ? t('phoneRequired') : /^(\+98|0098|98)?0?9\d{9}$/.test(phone) ? undefined : t('phoneInvalid'),
      messenger: form.messenger ? undefined : t('messengerRequired'),
      handle: form.handle.trim() ? undefined : t('handleRequired'),
    };
    setErrors(found);
    if (Object.values(found).some(Boolean)) return;
    setBusy(true);
    setFailed(undefined);
    try {
      const result = await designPacks.saveContact(locale, order, { phone, messenger: form.messenger as Contact['messenger'], handle: form.handle.trim() });
      onSaved(result.design);
    } catch (reason) {
      const code = reason instanceof ApiError ? reason.code : undefined;
      setFailed(code === 'already' ? 'already' : code === 'order_changed' ? 'closed' : 'saveError');
    } finally {
      setBusy(false);
    }
  }

  return <Stack component="form" noValidate gap={2} onSubmit={submit} textAlign="start">
    <Typography component="h2" variant="h6" fontWeight={800}>{t('contactTitle')}</Typography>
    <TextField label={t('phone')} value={form.phone} required error={!!errors.phone} helperText={errors.phone ?? t('phoneHint')}
      onChange={event => set('phone', event.target.value)} slotProps={{ htmlInput: { inputMode: 'tel', dir: 'ltr', maxLength: 20 } }} />
    <TextField select label={t('messenger')} value={form.messenger} required error={!!errors.messenger} helperText={errors.messenger}
      onChange={event => set('messenger', event.target.value)}>
      {messengers.map(item => <MenuItem key={item} value={item}>{t(`messengers.${item}`)}</MenuItem>)}
    </TextField>
    <TextField label={t('handle')} value={form.handle} required error={!!errors.handle} helperText={errors.handle}
      onChange={event => set('handle', event.target.value)} slotProps={{ htmlInput: { dir: 'auto', maxLength: 100 } }} />
    {failed && <Alert severity="error">{t(failed)}</Alert>}
    <Button type="submit" variant="contained" loading={busy}>{t('saveContact')}</Button>
  </Stack>;
}
