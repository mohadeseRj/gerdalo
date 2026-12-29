'use client';

import { Alert, Box, Button, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useState, type FormEvent } from 'react';
import { JalaliDatePicker } from '@/components/common/JalaliDatePicker';
import { useAuth } from '@/contexts/AuthContext';
import apiClient, { ApiError } from '@/lib/api-client';
import { nationalIdDigits } from '@/lib/marketplace-format';
import { card } from './parts';

/** Asks only for the account fields that are still empty and stores them in the profile (F-233). */
export default function ProfileCompletion({ missing, onSaved }: { missing: string[]; onSaved: () => void }) {
  const t = useTranslations('common.checkoutShipping');
  const profile = useTranslations('common.marketplaceProfile');
  const locale = useLocale();
  const { refreshUser } = useAuth();
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, unknown>>({});
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    const empty = missing.filter(field => !values[field]?.trim());
    setErrors(Object.fromEntries(empty.map(field => [field, true])));
    if (empty.length) return;
    setSaving(true);
    setFailed(false);
    try {
      await apiClient(`/${locale}/v1/account/profile`, {
        method: 'PUT', requiresAuth: true, disable401Redirect: true,
        body: JSON.stringify(Object.fromEntries(missing.map(field => [field, values[field]]))),
      });
      await refreshUser();
      onSaved();
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) setErrors(error.errors ?? {});
      else setFailed(true);
    } finally {
      setSaving(false);
    }
  }

  function field(name: string) {
    const common = {
      key: name, name, label: profile(`fields.${name}`), value: values[name] ?? '', disabled: saving,
      error: !!errors[name], helperText: errors[name] ? profile(`fieldErrors.${name}`) : undefined,
    };
    const change = (value: string) => {
      setValues(current => ({ ...current, [name]: value }));
      setErrors(current => ({ ...current, [name]: undefined }));
    };
    if (name === 'birth_date') {
      return locale === 'fa'
        ? <JalaliDatePicker key={name} label={common.label} value={common.value} size="medium" disabled={saving}
          onChange={change} error={common.error} helperText={common.helperText} />
        : <TextField {...common} key={name} type="date" onChange={event => change(event.target.value)} slotProps={{ inputLabel: { shrink: true } }} />;
    }
    if (name === 'gender') {
      return <TextField {...common} key={name} select onChange={event => change(event.target.value)}>
        {(['female', 'male'] as const).map(value => <MenuItem key={value} value={value}>{profile(`genders.${value}`)}</MenuItem>)}
      </TextField>;
    }
    const ltr = name === 'national_id' || name === 'contact_email';
    return <TextField {...common} key={name} type={name === 'contact_email' ? 'email' : 'text'} onChange={event => change(name === 'national_id' ? nationalIdDigits(event.target.value) : event.target.value)}
      slotProps={{ htmlInput: ltr ? { dir: 'ltr', inputMode: name === 'national_id' ? 'numeric' : 'email', maxLength: name === 'national_id' ? undefined : 190 } : { maxLength: 100 } }} />;
  }

  return <Paper component="section" sx={card}>
    <Stack component="form" noValidate onSubmit={save} gap={2}>
      <Typography component="h2" variant="h6" fontWeight={800}>{t('profileTitle')}</Typography>
      <Typography variant="body2" color="text.secondary">{t('profileHint')}</Typography>
      {failed && <Alert severity="error">{t('saveError')}</Alert>}
      <Box sx={{ display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' } }}>
        {missing.map(field)}
      </Box>
      <Button type="submit" variant="outlined" loading={saving} sx={{ alignSelf: 'flex-start' }}>{t('profileSave')}</Button>
    </Stack>
  </Paper>;
}
