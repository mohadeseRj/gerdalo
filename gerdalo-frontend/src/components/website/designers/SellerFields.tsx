import { useState, useEffect } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import apiClient, { ApiError } from '@/lib/api-client';
import { nationalIdDigits } from '@/lib/marketplace-format';
import type { AddressProvince, SavedAddress } from '../account/addresses/addressTypes';
import SellerAddress from './SellerAddress';
import { auth, type Fields, type FormState, type Guide } from '@/services/sellerService';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import styles from './Application.module.css';
import SellerFiles from './SellerFiles';
import { BirthDatePicker } from '@/components/common/JalaliDatePicker';

export const stepFields = [
  ['terms_version', 'accept_terms'],
  ['first_name', 'last_name', 'phone', 'national_id', 'birth_date', 'gender', 'document', 'identity_file', 'identity_back_file',
    'province_id', 'city_id', 'address_line', 'postal_code', 'contact_email'],
  ['artist', 'bio', 'avatar'],
  ['experience', 'duration', 'specialties', 'other', 'tools', 'sample_files'],
  ['accept_rights', 'accept_accuracy'],
];
const skills = ['typography', 'illustration', 'logo', 'character', 'pattern', 'calligraphy', 'other'];
const tools = ['illustrator', 'photoshop', 'procreate', 'corel', 'other'];
export default function SellerFields({ form, fields, step, guide, endpoint, change, error, busy, setBusy, locations, onAddress }: {
  form: FormState; fields: Fields; step: number; guide: Guide; endpoint: string;
  change: (key: string, value: Fields[string]) => void; error: (key: string) => string | undefined;
  onAddress: (address: SavedAddress) => void;
  busy: boolean; setBusy: (busy: boolean) => void; locations: AddressProvince[];
}) {
  const t = useTranslations('common.seller');
  const locale = useLocale();
  const [opened, setOpened] = useState<number>();
  const [name, setName] = useState('');
  const [checking, setChecking] = useState(false);
  const artist = String(fields.artist ?? '');
  useEffect(() => {
    if (step !== 3 || artist.trim().length < 2) { setChecking(false); setName(''); return; }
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
    const number = key === 'national_id';
    const value = String(fields[key] ?? '');
    if (key === 'birth_date') {
      return <Box id={key} key={key} className={styles.date}>
        <BirthDatePicker locale={locale} jalali required={required} label={t(key)} value={value} size="medium" disabled={form.locked.includes(key)}
          onChange={date => change(key, date)} error={!!error(key)} helperText={error(key)} />
      </Box>;
    }
    const displayed = number && locale === 'fa' ? value.replace(/[0-9]/g, c => String.fromCharCode(1776 + Number(c))) : value;
    return <TextField key={key} id={key} name={key} label={required ? t(key) : t('optionalField', { label: t(key) })} placeholder={step === 2 && t.has(key + 'Hint') ? t(key + 'Hint') : undefined} required={required} fullWidth value={displayed}
      multiline={key === 'bio'} minRows={key === 'bio' ? 3 : undefined}
      type={key === 'contact_email' ? 'email' : 'text'}
      disabled={form.locked.includes(key)} error={!!error(key) || key === 'artist' && !!name && name !== 'available'}
      helperText={error(key) || (key === 'artist' && (checking ? t('checking') : name ? t.has(name) ? t(name) : t('invalid') : ''))}
      slotProps={{ htmlInput: {
        dir: number ? 'ltr' : undefined,
        inputMode: number ? 'numeric' : undefined, maxLength: key === 'national_id' ? undefined : max,
      } }} onChange={event => change(key, number ? nationalIdDigits(event.target.value) : event.target.value)} />;
  };
  const select = (key: string, choices: string[]) => <TextField select fullWidth required={key !== 'gender'} id={key} label={key === 'gender' ? t('optionalField', { label: t(key) }) : t(key)}
    value={fields[key] ?? ''} error={!!error(key)} helperText={error(key)} onChange={e => change(key, e.target.value)}>
    {key === 'gender' && <MenuItem value="">{t('unspecified')}</MenuItem>}
    {choices.map(option => <MenuItem key={option} value={option}>{t(key === 'document' ? option === 'card' ? 'cardID' : 'birthID' : option)}</MenuItem>)}
  </TextField>;
  const check = (key: string) => <Box id={key} key={key}>
    <FormControlLabel required control={<Checkbox checked={!!fields[key]} onChange={e => change(key, e.target.checked)} />} label={t(key)} />
    {error(key) && <Typography color="error">{error(key)}</Typography>}
  </Box>;
  const group = (key: string, options: string[]) => <Stack gap={1} id={key}>
    <Typography fontWeight={600}>{key === 'specialties' ? <>{t(key)} <span style={{ color: 'var(--danger)' }}>*</span></> : t('optionalField', { label: t(key) })}</Typography>
    <Stack direction="row" flexWrap="wrap">
      {options.map(option => <FormControlLabel key={option} label={t(option)} control={<Checkbox checked={list(key).includes(option)}
        onChange={e => change(key, e.target.checked ? [...list(key), option] : list(key).filter(item => item !== option))} />} />)}
    </Stack>
    {error(key) && <Typography color="error">{error(key)}</Typography>}
  </Stack>;
  const files = (key: string, kind: 'identity' | 'sample' | 'avatar', limit = 1) =>
    <SellerFiles key={key} field={key} birthDocument={fields.document === 'birth'}
      endpoint={endpoint} kind={kind} limit={limit} busy={busy} setBusy={setBusy}
      ids={kind === 'sample' ? list(key) : fields[key] ? [String(fields[key])] : []}
      change={ids => change(key, kind === 'sample' ? ids : ids[0] ?? null)} error={error(key)} />;
  return <Box className={styles.fields}>
    {step === 1 && <Stack id="accept_terms" gap={2} sx={{ gridColumn: '1 / -1' }}>
      <Typography id="terms_version" color="text.secondary" fontSize={17}>{t('terms_version')} {guide.version.toLocaleString(locale)}</Typography>
      {!guide.translated && <Alert severity="info">{t('untranslated')}</Alert>}
      {guide.terms ? <>
        <Box className={styles.terms}>
          <strong><DescriptionOutlined />{t('step1')}</strong>
          <Button variant="outlined" onClick={() => setOpened(guide.version)} aria-expanded={opened === guide.version}>
            {t('readTerms')}
          </Button>
        </Box>
        {opened === guide.version && <Typography tabIndex={0} sx={{ whiteSpace: 'pre-wrap', overflowY: 'auto', maxHeight: 400 }}>
          {guide.terms}
        </Typography>}
        <FormControlLabel control={<Checkbox checked={!!fields.accept_terms}
          disabled={opened !== guide.version || !!fields.accept_terms}
          onChange={() => change('accept_terms', true)} />} label={t('accept_terms')} />
        {!fields.accept_terms && <Typography color="text.secondary" variant="body2">
          {t(opened === guide.version ? 'acceptHint' : 'readHint')}
        </Typography>}
      </> : <Alert severity="warning">{t('terms_changed')}</Alert>}
      {error('accept_terms') && <Alert severity="error">{error('accept_terms')}</Alert>}
    </Stack>}
    {step === 2 && <>
      <Typography component="h3" fontWeight={700}>{t('identityTitle')}</Typography>
      {text('first_name')}{text('last_name')}
      <TextField disabled required id="phone" error={!!error('phone')} helperText={error('phone')} label={t('phone')} value={form.phone ?? ''} slotProps={{ htmlInput: { dir: 'ltr' } }} />
      {text('national_id', true, 10)}{text('birth_date')}
      {select('gender', ['female', 'male'])}
      {select('document', ['card', 'birth'])}
      <Box className={styles.identitySlots}>
        {files('identity_file', 'identity')}
        {fields.document !== 'birth' && files('identity_back_file', 'identity')}
      </Box>
      {error('national_id') && <Button component={Link} href="/contact/">{t('help')}</Button>}
      <Typography component="h3" fontWeight={700}>{t('addressHeading')}</Typography>
      <SellerAddress fields={fields} locations={locations} error={error} busy={busy} onSelect={onAddress} />
      {text('contact_email', false, 190)}
    </>}
    {step === 3 && <>
      {text('artist', false, 30)}{text('bio', false, 300)}{files('avatar', 'avatar')}
    </>}
    {step === 4 && <>
      {select('experience', ['beginner', 'experienced'])}
      {fields.experience === 'experienced' && select('duration', ['lt1', 'one3', 'three5', 'gt5'])}
      {group('specialties', skills)}{list('specialties').includes('other') && text('other')}
      {group('tools', tools)}
      {files('sample_files', 'sample', 5)}
    </>}
    {step === 5 && <Stack gap={1} sx={{ gridColumn: '1 / -1' }}>
      {(!fields.accept_rights || !fields.accept_accuracy) && <Typography color="text.secondary">{t('confirmHint')}</Typography>}
      {check('accept_rights')}{check('accept_accuracy')}
    </Stack>}
  </Box>;
}
