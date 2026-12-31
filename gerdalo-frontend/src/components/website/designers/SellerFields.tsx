import { useState, useEffect } from 'react';
import { InputAdornment, Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import apiClient, { ApiError } from '@/lib/api-client';
import { iranianIban, nationalIdDigits } from '@/lib/marketplace-format';
import { locationName, type AddressProvince } from '../account/addresses/addressTypes';
import { auth, type Fields, type FormState, type Guide } from '@/services/sellerService';
import styles from './SellerPage.module.css';
import SellerFiles from './SellerFiles';
import { BirthDatePicker } from '@/components/common/JalaliDatePicker';

export const stepFields = [
  ['first_name', 'last_name', 'national_id', 'birth_date', 'document', 'identity_file'],
  ['iban', 'card', 'holder'],
  ['province_id', 'city_id', 'address_line', 'postal_code', 'contact_email'],
  ['artist', 'bio', 'avatar', 'links', 'consent'],
  ['experience', 'duration', 'specialties', 'other', 'tools', 'shop', 'samples', 'sample_files'],
  ['terms_version', 'accept_terms', 'accept_rights', 'accept_accuracy'],
];
const skills = ['typography', 'illustration', 'logo', 'character', 'pattern', 'calligraphy', 'other'];
const tools = ['illustrator', 'photoshop', 'procreate', 'corel', 'other'];
const numerical = ['national_id', 'card', 'postal_code', 'iban'];
const digit = (value: string) => value.replace(/[۰-۹٠-٩]/g, c => String(c.charCodeAt(0) % 16));

export default function SellerFields({ form, fields, step, guide, endpoint, change, error, busy, setBusy, locations }: {
  form: FormState; fields: Fields; step: number; guide: Guide; endpoint: string;
  change: (key: string, value: Fields[string]) => void; error: (key: string) => string | undefined;
  busy: boolean; setBusy: (busy: boolean) => void; locations: AddressProvince[];
}) {
  const t = useTranslations('common.seller');
  const locale = useLocale();
  const [name, setName] = useState('');
  const [checking, setChecking] = useState(false);
  const artist = String(fields.artist ?? '');
  useEffect(() => {
    if (step !== 4 || artist.trim().length < 2) { setName(''); return; }
    const controller = new AbortController();
    setChecking(true);
    const timer = setTimeout(() => {
      apiClient(endpoint + '/name', { ...auth, method: 'POST', signal: controller.signal, body: JSON.stringify({ artist }) })
        .then(() => setName('available')).catch(reason => {
          if (!controller.signal.aborted) setName(reason instanceof ApiError ? reason.errors?.artist?.[0] ?? 'error' : 'error');
        }).finally(() => { if (!controller.signal.aborted) setChecking(false); });
    }, 400);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [artist, endpoint, step]);
  const list = (key: string) => (fields[key] as string[] | undefined) ?? [];
  const text = (key: string, required = true, max = 100) => {
    const number = numerical.includes(key);
    const value = String(fields[key] ?? '');
    if (key === 'birth_date') {
      return <Box id={key} key={key} className={styles.date}>
        <BirthDatePicker locale={locale} required={required} label={t(key)} value={value} size="medium" disabled={form.locked.includes(key)}
          onChange={date => change(key, date)} error={!!error(key)} helperText={error(key)} />
      </Box>;
    }
    const displayed = number && locale === 'fa' ? value.replace(/[0-9]/g, c => String.fromCharCode(1776 + Number(c))) : value;
    if (key === 'iban') {
      return <TextField id={key} name={key} label={t(key)} required fullWidth
        disabled={form.locked.includes(key)} error={!!error(key)} helperText={error(key)}
        value={displayed.replace(/^IR/i, '')} onChange={event => change(key, iranianIban(event.target.value))}
        slotProps={{
          input: { dir: 'ltr', startAdornment: <InputAdornment position="start">IR</InputAdornment> },
          htmlInput: { dir: 'ltr', inputMode: 'numeric' },
        }} />;
    }
    return <TextField key={key} id={key} name={key} label={t(key)} placeholder={step === 1 ? t(key + 'Hint') : undefined} required={required} fullWidth value={displayed}
      multiline={key === 'address_line' || key === 'bio'} minRows={key === 'address_line' || key === 'bio' ? 3 : undefined}
      type={key === 'contact_email' ? 'email' : 'text'}
      disabled={form.locked.includes(key)} error={!!error(key) || key === 'artist' && !!name && name !== 'available'}
      helperText={error(key) || (key === 'artist' && (checking ? t('checking') : name ? t(name) : ''))}
      slotProps={{ htmlInput: {
        dir: number ? 'ltr' : undefined,
        inputMode: number ? 'numeric' : undefined, maxLength: key === 'national_id' ? undefined : max,
      } }} onChange={event => change(key, key === 'national_id' ? nationalIdDigits(event.target.value) : number ? digit(event.target.value) : event.target.value)} />;
  };
  const select = (key: string, choices: string[]) => <TextField select fullWidth required id={key} label={t(key)}
    value={fields[key] ?? ''} error={!!error(key)} helperText={error(key)} onChange={e => change(key, e.target.value)}>
    {choices.map(option => <MenuItem key={option} value={option}>{t(key === 'document' ? option === 'card' ? 'cardID' : 'birthID' : option)}</MenuItem>)}
  </TextField>;
  const check = (key: string) => <Box id={key} key={key}>
    <FormControlLabel control={<Checkbox checked={!!fields[key]} onChange={e => change(key, e.target.checked)} />} label={t(key)} />
    {error(key) && <Typography color="error">{error(key)}</Typography>}
  </Box>;
  const group = (key: string, options: string[]) => <Stack gap={1} id={key}>
    <Typography>{t(key)}</Typography>
    <Stack direction="row" flexWrap="wrap">
      {options.map(option => <FormControlLabel key={option} label={t(option)} control={<Checkbox checked={list(key).includes(option)}
        onChange={e => change(key, e.target.checked ? [...list(key), option] : list(key).filter(item => item !== option))} />} />)}
    </Stack>
    {error(key) && <Typography color="error">{error(key)}</Typography>}
  </Stack>;
  const links = (key: string, max: number) => <Stack gap={1} id={key}>
    {list(key).map((value, index) => <Stack direction="row" gap={1} key={index}>
      <TextField fullWidth type="url" label={t(key)} value={value} error={!!error(key + '.' + index)}
        helperText={error(key + '.' + index)} onChange={e => change(key, list(key).map((item, i) => i === index ? e.target.value : item))} />
      <Button onClick={() => change(key, list(key).filter((_, i) => i !== index))}>{t('remove')}</Button>
    </Stack>)}
    <Button variant="outlined" disabled={list(key).length >= max} onClick={() => change(key, [...list(key), ''])}>
      {t('add')} {t(key)} · {list(key).length}/{max}
    </Button>
    {error(key) && <Typography color="error">{error(key)}</Typography>}
  </Stack>;
  const files = (key: string, kind: 'identity' | 'sample' | 'avatar', limit = 1) =>
    <SellerFiles endpoint={endpoint} kind={kind} limit={limit} busy={busy} setBusy={setBusy}
      ids={kind === 'sample' ? list(key) : fields[key] ? [String(fields[key])] : []}
      change={ids => change(key, kind === 'sample' ? ids : ids[0] ?? null)} error={error(key)} />;
  const province = locations.find(p => p.id === Number(fields.province_id));
  const options = (key: string, values: AddressProvince[] | AddressProvince['cities']) =>
    <TextField select required fullWidth id={key} label={t(key)} value={fields[key] ?? ''} error={!!error(key)}
      helperText={error(key)} onChange={e => {
        change(key, Number(e.target.value));
        if (key === 'province_id') change('city_id', null);
      }}>
      {values.map(item => <MenuItem key={item.id} value={item.id}>{locationName(item, locale)}</MenuItem>)}
    </TextField>;
  return <Box className={styles.fields}>
    {step === 1 && <>
      {text('first_name')}{text('last_name')}
      <TextField disabled required label={t('phone')} value={form.phone ?? ''} slotProps={{ htmlInput: { dir: 'ltr' } }} />
      {text('national_id', true, 10)}{text('birth_date')}
      {select('document', ['card', 'birth'])}
      {files('identity_file', 'identity')}
      {error('national_id') && <Button component={Link} href="/contact/">{t('help')}</Button>}
    </>}
    {step === 2 && <>
      {text('iban', true)}{text('card', true, 16)}{text('holder', true, 200)}
      <Typography>{t('holder_invalid')}</Typography>
    </>}
    {step === 3 && <>
      {options('province_id', locations)}{options('city_id', province?.cities ?? [])}
      {text('address_line', true, 500)}{text('postal_code', true, 10)}{text('contact_email', false, 190)}
    </>}
    {step === 4 && <>
      {text('artist', true, 30)}{text('bio', false, 300)}{files('avatar', 'avatar')}
      {links('links', 3)}{check('consent')}
    </>}
    {step === 5 && <>
      {select('experience', ['beginner', 'experienced'])}
      {fields.experience === 'experienced' && select('duration', ['lt1', 'one3', 'three5', 'gt5'])}
      {group('specialties', skills)}{list('specialties').includes('other') && text('other')}
      {group('tools', tools)}{text('shop', false, 500)}
      {links('samples', 5 - list('sample_files').length)}{files('sample_files', 'sample', 5 - list('samples').length)}
    </>}
    {step === 6 && <>
      <Button component={Link} href="/designer-request/terms/" target="_blank" rel="noopener noreferrer">{t('readTerms')} · {guide.version}</Button>
      {!guide.terms && <Alert severity="warning">{t('terms_changed')}</Alert>}
      {check('accept_terms')}{check('accept_rights')}{check('accept_accuracy')}
    </>}
  </Box>;
}
