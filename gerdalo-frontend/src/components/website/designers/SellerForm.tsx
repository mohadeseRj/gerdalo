import { useState, useEffect, useRef } from 'react';
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { withLocalePrefix, buildSignInUrl } from '@/lib/redirects';
import apiClient, { ApiError } from '@/lib/api-client';
import { auth, sellerEndpoint, sellerGuide, type FormState, type Fields, type Guide } from '@/services/sellerService';
import { locationName, type AddressProvince } from '../account/addresses/addressTypes';
import SellerFields, { stepFields } from './SellerFields';

export default function SellerForm({ guide, origin }: { guide: Guide; origin: string }) {
  const t = useTranslations('common.seller');
  const locale = useLocale();
  const { user, loading, refreshUser } = useAuth();
  const endpoint = sellerEndpoint(locale);
  const [form, setForm] = useState<FormState>();
  const [fields, setFields] = useState<Fields>({});
  const [locations, setLocations] = useState<AddressProvince[]>([]);
  const [step, setStep] = useState(1);
  const [editing, setEditing] = useState(false);
  const [review, setReview] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [retry, setRetry] = useState(0);
  const [lastAction, setLastAction] = useState<'advance' | 'draft' | 'submit'>('draft');
  const [welcome, setWelcome] = useState(false);
  const [success, setSuccess] = useState(false);
  const [updatedGuide, setUpdatedGuide] = useState<Guide>();
  const submitLock = useRef(false);
  const leaving = useRef(false);
  const source = '/designer-request/?form=1' + (origin ? '&next=' + encodeURIComponent(origin) : '');
  const login = buildSignInUrl(source);
  const hasAccount = user?.type === 'customer' || user?.type === 'designer';
  useEffect(() => {
    if (!hasAccount) return;
    let active = true;
    const controller = new AbortController();
    const options = { ...auth, signal: controller.signal };
    Promise.all([apiClient<FormState>(endpoint + '/form', options),
      apiClient<{ data: AddressProvince[] }>('/' + locale + '/v1/account/address-locations', options)])
      .then(([state, data]) => {
        if (!active) return;
        setForm(state);
        setFields({ ...state.fields, ...(state.fields.terms_version === guide.version ? {} : {
          terms_version: guide.version, accept_terms: false, accept_accuracy: false, accept_rights: false,
        }) });
        setLocations(data.data);
        setStep(state.step);
        setMessage(old => old === 'already_submitted' ? old : '');
        if (state.welcome) {
          void apiClient<{ show: boolean }>(endpoint + '/welcome', { ...auth, method: 'POST' })
            .then(result => setWelcome(result.show)).catch(() => undefined);
        }
      }).catch(() => { if (active) setMessage('error'); });
    return () => { active = false; controller.abort(); };
  }, [endpoint, hasAccount, locale, retry, guide.version]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      if (leaving.current) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  function change(key: string, value: Fields[string]) {
    setFields(old => ({ ...old, [key]: value, ...(key === 'experience' && value === 'beginner' ? { duration: null } : {}) }));
    setDirty(true);
    setErrors(old => ({ ...old, [key]: [] }));
    setMessage('');
  }
  function showStep(index: number) {
    setStep(index);
    setErrors({});
    setReview(false);
    document.getElementById('form')?.scrollIntoView({ behavior: 'smooth' });
  }
  const error = (key: string) => {
    const reason = errors[key]?.[0];
    return reason ? t.has(reason) ? t(reason) : t('invalid') : undefined;
  };
  async function save(action: 'advance' | 'draft' | 'submit') {
    if (!form || submitLock.current || uploading) return;
    submitLock.current = true;
    setLastAction(action);
    setBusy(true);
    setErrors({});
    setMessage('');
    const submit = action === 'submit';
    try {
      const updated = await apiClient<FormState>(endpoint + (submit ? '/submit' : '/draft'), {
        ...auth, method: submit ? 'POST' : 'PUT',
        body: JSON.stringify({ revision: form.revision, step, fields, advance: action === 'advance' }),
      });
      setForm(updated);
      setFields(updated.fields);
      setDirty(false);
      if (submit) {
        setSuccess(true);
        void refreshUser();
        if (origin.startsWith('/checkout/')) {
          leaving.current = true;
          window.location.assign(withLocalePrefix(origin, locale));
        }
      } else if (action === 'draft') {
        setMessage('saved');
        if (!user?.seller_draft) void refreshUser();
      }
      else if (editing || step === 6) { setReview(true); setEditing(false); }
      else showStep(updated.step);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 422) {
        const errors = reason.errors ?? {};
        const key = Object.keys(errors)[0]?.split('.')[0];
        const index = stepFields.findIndex(row => row.includes(key));
        if (index >= 0) { setStep(index + 1); setReview(false); }
        setErrors(errors);
        if (key === 'terms_version') {
          setMessage('terms_changed');
          setFields(old => ({ ...old, accept_terms: false, accept_accuracy: false, accept_rights: false }));
          const latest = await sellerGuide(locale).catch(() => undefined);
          if (latest) {
            setUpdatedGuide(latest);
            setFields(old => ({ ...old, terms_version: latest.version }));
          }
        }
        setTimeout(() => document.getElementById(key)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 100);
      } else if (reason instanceof ApiError && reason.status === 409) {
        setMessage(reason.message === 'already_submitted' ? 'already_submitted' : 'conflict');
        if (reason.message === 'already_submitted') { setDirty(false); setRetry(n => n + 1); }
      } else setMessage('error');
    } finally { submitLock.current = false; setBusy(false); }
  }
  if (loading) return <Skeleton height={350} />;
  if (!hasAccount) return <Button component={Link} href={login} variant="contained">{t('signin')}</Button>;
  if (!form) return message ? <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t(message)}</Alert> : <Skeleton height={350} />;
  const status = form.status;
  const readonly = status === 'pending_review' || status === 'approved' || status === 'blocked' || status === 'disabled';
  const date = (value: string) => new Date(value.replace(' ', 'T') + (value.includes('T') ? '' : 'Z')).toLocaleDateString(locale);
  const province = locations.find(p => p.id === Number(fields.province_id));
  function display(key: string) {
    const value = fields[key];
    if (key === 'birth_date' && typeof value === 'string' && value) return date(value);
    if (key === 'province_id' && province) return locationName(province, locale);
    if (key === 'city_id') {
      const city = province?.cities.find(c => c.id === Number(value));
      return city ? locationName(city, locale) : '—';
    }
    if (key === 'document') return t(value === 'birth' ? 'birthID' : 'cardID');
    if (['identity_file', 'avatar'].includes(key)) return value ? '✓' : '—';
    if (key === 'sample_files') return Array.isArray(value) ? value.length : 0;
    if (Array.isArray(value)) return value.map(item => t.has(item) ? t(item) : item).join(' · ');
    if (typeof value === 'boolean') return value ? '✓' : '—';
    return typeof value === 'string' && t.has(value) ? t(value) : String(value ?? '—');
  }
  const summary = <Stack gap={2}>
    {stepFields.map((keys, index) => <Box key={index} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography fontWeight={700}>{t('step' + (index + 1))}</Typography>
        {!readonly && <Button onClick={() => { setEditing(true); showStep(index + 1); }}>{t('edit')}</Button>}
      </Stack>
      {keys.filter(key => fields[key] != null).map(key => <Typography key={key} variant="body2" sx={{ overflowWrap: 'anywhere' }}>
        {t(key)} · <bdi>{display(key)}</bdi>
      </Typography>)}
    </Box>)}
  </Stack>;
  const fee = <Alert severity="info">{t('fee', { amount: guide.fee.toLocaleString(locale) })}</Alert>;
  return <Stack gap={2}>
    {status && <Alert severity={status === 'approved' ? 'success' : 'info'}>
      {t(status)} {form.submitted && ' · ' + date(form.submitted)}
      {form.reason && <Typography sx={{ overflowWrap: 'anywhere' }}>{form.reviewer} · {form.reason}</Typography>}
    </Alert>}
    {success && <Alert severity="success">{t('registered')}</Alert>}
    {readonly && message === 'already_submitted' && <Alert severity="info">{t('already_submitted')}</Alert>}
    {welcome && <Alert severity="success">{t('welcome')}</Alert>}
    {form.legacy && <Stack gap={1}>{[form.legacy.experience, form.legacy.plans, form.legacy.portfolio].map((value, i) =>
      value && <Typography key={i} sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>)}</Stack>}
    {status === 'approved' ? <Button component={Link} href="/studio/">{t('studio')}</Button>
      : status === 'disabled' || status === 'blocked' ? <Button component={Link} href="/contact/">{t('help')}</Button>
      : status === 'pending_review' ? <>
        {form.has_form && summary}
        <Stack direction="row" gap={1}><Button component={Link} href="/">{t('home')}</Button>
          <Button component={Link} href={origin || '/products/'}>{t('shopBack')}</Button></Stack>
      </> : <>
        <Typography>{t('proof')}</Typography>
        {form.expires && <Typography>{t('expires', { date: date(form.expires) })}</Typography>}
        {message && <Alert severity={message === 'saved' ? 'success' : 'warning'}>{t(message)}
          {message === 'error' && <>
            <Button onClick={() => void save(lastAction)}>{t('retry')}</Button>
            <Button component={Link} href={login}>{t('signin')}</Button>
          </>}
          {message === 'conflict' && <Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}
        </Alert>}
        <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '190px minmax(0,1fr)' }, gap: 2 }}>
          <Stack sx={{ flexDirection: { xs: 'row', md: 'column' }, gap: 1, overflow: 'auto' }}>
            {stepFields.map((_, i) => <Button key={i} size="small" disabled={busy || uploading || i > form.completed}
              variant={step === i + 1 && !review ? 'contained' : 'soft'} onClick={() => showStep(i + 1)}
              sx={{ minWidth: { xs: 40, md: 140 }, minHeight: 44 }}>
              {(i + 1).toLocaleString(locale)} {i < form.completed ? '✓' : ''}
              <Box component="span" sx={{ display: { xs: 'none', md: 'inline' } }}>{t('step' + (i + 1))}</Box>
            </Button>)}
          </Stack>
          <Stack gap={2}>
            <Typography variant="h6">{t(review ? 'review' : 'step' + step)}</Typography>
            {review ? summary : <SellerFields form={form} fields={fields} step={step} error={error} guide={updatedGuide ?? guide}
              endpoint={endpoint} change={change} busy={uploading} setBusy={setUploading} locations={locations} />}
            {step >= 3 && fee}
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ position: { xs: 'sticky', md: 'static' }, bottom: { xs: 68, md: 0 },
              bgcolor: 'var(--paper-0)', p: 1, zIndex: 2 }}>
              {!review && step > 1 && <Button disabled={busy || uploading} onClick={() => showStep(step - 1)}>{t('previous')}</Button>}
              <Button disabled={busy || uploading} onClick={() => void save('draft')}>{t('save')}</Button>
              <Button variant="contained" loading={busy} disabled={uploading} onClick={() => void save(review ? 'submit' : 'advance')}>
                {t(review ? 'submit' : step === 6 ? 'review' : 'next')}
              </Button>
              <Button onClick={() => {
                if (dirty && !confirm(t('unsaved'))) return;
                leaving.current = true;
                window.location.assign(withLocalePrefix(origin || '/', locale));
              }}>{t('cancel')}</Button>
            </Stack>
          </Stack>
        </Box>
      </>}
  </Stack>;
}
