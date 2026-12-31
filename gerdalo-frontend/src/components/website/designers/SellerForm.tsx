import { useState, useEffect, useRef } from 'react';
import { Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { useTranslations, useLocale } from 'next-intl';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { withLocalePrefix, buildSignInUrl } from '@/lib/redirects';
import apiClient, { ApiError } from '@/lib/api-client';
import { auth, sellerEndpoint, sellerGuide, type FormState, type Fields, type Guide } from '@/services/sellerService';
import { locationName, type AddressProvince, type SavedAddress } from '../account/addresses/addressTypes';
import CalendarTodayOutlined from '@mui/icons-material/CalendarTodayOutlined';
import { formatMarketplaceDate } from '@/lib/marketplace-format';
import ApplicationStepper from './ApplicationStepper';
import styles from './Application.module.css';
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
  const [invalidated, setInvalidated] = useState(stepFields.length);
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
  const currentGuide = updatedGuide ?? guide;
  const submitLock = useRef(false);
  const leaving = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const source = '/studio/become-designer/' + (origin ? '?next=' + encodeURIComponent(origin) : '');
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
        setUpdatedGuide(undefined);
        setInvalidated(stepFields.length);
        setErrors({});
        setDirty(false);
        setReview(false);
        const accepted = state.fields.terms_version === guide.version && !!state.fields.terms_accepted_at;
        const editable = !state.status || state.status === 'needs_correction' || state.status === 'rejected';
        setFields({ ...state.fields, ...(accepted || !editable ? {} : {
          terms_version: guide.version, accept_terms: false, accept_accuracy: false, accept_rights: false,
        }) });
        setLocations(data.data);
        setStep(accepted ? state.step : 1);
        setMessage(old => old === 'already_submitted' ? old : '');
        if (state.welcome) {
          void apiClient<{ show: boolean }>(endpoint + '/welcome', { ...auth, method: 'POST' })
            .then(result => setWelcome(result.show)).catch(() => undefined);
        }
      }).catch(reason => {
        if (active) setMessage(reason instanceof ApiError && reason.status === 403 ? 'accessDenied' : navigator.onLine ? 'error' : 'offline');
      });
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
  function updateFields(changes: Fields) {
    setFields(old => ({ ...old, ...changes }));
    setDirty(true);
    setInvalidated(previous => Math.min(previous, step - 1));
    setErrors(old => Object.fromEntries(Object.entries(old).filter(([field]) => !(field.split('.')[0] in changes))));
    if (message !== 'expiredDraft') setMessage('');
  }
  function change(key: string, value: Fields[string]) {
    updateFields({ [key]: value, ...(key === 'experience' && value === 'beginner' ? { duration: null } : {}) });
  }
  function selectAddress({ province_id, city_id, address_line, postal_code }: SavedAddress) {
    updateFields({ province_id, city_id, address_line, postal_code });
  }
  function showStep(index: number) {
    setStep(index);
    setReview(false);
    if (message !== 'expiredDraft') setMessage('');
  }
  useEffect(() => {
    if (!heading.current) return;
    heading.current.focus({ preventScroll: true });
    heading.current.scrollIntoView({ block: 'nearest' });
  }, [step, review]);

  const error = (key: string) => {
    const reason = Object.entries(errors).find(([field]) => field.split('.')[0] === key)?.[1][0];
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
        body: JSON.stringify({ flow: 'studio', revision: form.revision, step, fields, advance: action === 'advance' }),
      });
      setForm(updated);
      setInvalidated(stepFields.length);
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
      else if (step === 5) { setReview(true); }
      else showStep(updated.step);
    } catch (reason) {
      if (reason instanceof ApiError && reason.status === 422) {
        const errors = reason.errors ?? {};
        const key = Object.keys(errors)[0]?.split('.')[0];
        const index = stepFields.findIndex(row => row.includes(key));
        setErrors(errors);
        if (index >= 0) {
          setStep(index + 1);
          setReview(false);
          setInvalidated(index);
        } else {
          setMessage('checkFields');
        }
        if (key === 'terms_version' || key === 'accept_terms') {
          setMessage('terms_changed');
          setStep(1);
          setFields(old => ({ ...old, accept_terms: false, accept_accuracy: false, accept_rights: false }));
          const latest = await sellerGuide(locale).catch(() => undefined);
          if (latest) {
            setUpdatedGuide(latest);
            setFields(old => ({ ...old, terms_version: latest.version }));
          }
        }
        if (key) {
          const target = ['province_id', 'city_id', 'postal_code'].includes(key) ? 'address_line' : key;
          setTimeout(() => document.getElementById(target)?.scrollIntoView({ block: 'center' }), 100);
        }
      } else if (reason instanceof ApiError && reason.status === 409) {
        setMessage(reason.message === 'already_submitted' ? 'already_submitted' : reason.message === 'expired' ? 'expiredDraft' : 'conflict');
        if (reason.message === 'already_submitted') { setDirty(false); setRetry(n => n + 1); }
      } else {
        setMessage(reason instanceof ApiError && reason.status === 403 ? 'accessDenied' : navigator.onLine ? 'saveFailed' : 'offline');
      }
    } finally { submitLock.current = false; setBusy(false); }
  }
  const confirmed = fields.accept_rights === true && fields.accept_accuracy === true;
  const ready = form?.completed === 4 && fields.accept_terms === true && confirmed && !dirty;
  const blocked = review ? !ready : step === 1 ? !fields.accept_terms : step === 5 && !confirmed;
  const expired = message === 'expiredDraft';
  const canContinue = !busy && !uploading && !expired;
  const completed = Math.min(form?.completed ?? 0, invalidated);
  const action = review ? 'submit' : 'advance';
  const proof = <Typography fontSize={17} color="text.secondary">{t('proof')}</Typography>;
  if (loading) return <Skeleton height={350} />;
  if (!hasAccount) return <>{proof}<Box className={styles.card}><Button component={Link} href={login} variant="contained">{t('signin')}</Button></Box></>;
  if (!form) return message ? <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t(message)}</Alert> : <Skeleton height={350} />;
  const status = form.status;
  const readonly = status === 'pending_review' || status === 'approved' || status === 'blocked' || status === 'disabled';
  const date = (value: string) => formatMarketplaceDate(value.replace(' ', 'T') + (value.includes('T') ? '' : 'Z'), locale);
  const province = locations.find(p => p.id === Number(fields.province_id));
  function display(key: string) {
    const value = key === "phone" ? form?.phone : fields[key];
    if (key === 'terms_version' && typeof value === 'number') return value.toLocaleString(locale);
    if (key === 'birth_date' && typeof value === 'string' && value) return new Date(value).toLocaleDateString(locale + '-u-ca-persian');
    if (key === 'province_id' && province) return locationName(province, locale);
    if (key === 'city_id') {
      const city = province?.cities.find(c => c.id === Number(value));
      return city ? locationName(city, locale) : '—';
    }
    if (['gender', 'duration', 'experience'].includes(key) && value && t.has(String(value))) return t(String(value));
    if (key === 'document') return t(value === 'birth' ? 'birthID' : 'cardID');
    if (['identity_file', 'identity_back_file', 'avatar'].includes(key)) return value ? '✓' : '—';
    if (key === 'sample_files') return Array.isArray(value) ? value.length : 0;
    if (Array.isArray(value)) return value.map(item => t.has(item) ? t(item) : item).join(' · ');
    if (typeof value === 'boolean') return value ? '✓' : '—';
    return String(value ?? '—');
  }
  const summary = <Box className={styles.summary}>
    {stepFields.map((keys, index) => <Box key={index} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', p: 2 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography fontWeight={600}>{t('step' + (index + 1))}</Typography>
        {!readonly && <Button onClick={() => { showStep(index + 1); }}>{t('edit')}</Button>}
      </Stack>
      <dl>{keys.filter(key => key === "phone" || fields[key] != null).map(key => <div key={key}>
        <dt>{t(key === 'identity_file' && fields.document === 'card' ? 'identityFront' : key)}</dt><dd><bdi>{display(key)}</bdi></dd>
      </div>)}</dl>
    </Box>)}
  </Box>;
  const fee = <Alert severity="info">{t('fee', { amount: currentGuide.fee.toLocaleString(locale) })}</Alert>;
  return <Stack gap={2.5}>
    {!readonly && proof}
    {!readonly && form.expires && <Box className={styles.deadline}>
      <CalendarTodayOutlined />{t('expires', { date: date(form.expires) })}
    </Box>}
    {!status && form.has_form && <Typography color="text.secondary">{t('draftStatus')}</Typography>}
    {status && <Alert severity={status === 'approved' ? 'success' : status === 'pending_review' ? 'info' : status === 'needs_correction' ? 'warning' : 'error'}>
      {t(status)} {form.submitted && ' · ' + date(form.submitted)}
      {form.reason && <Typography sx={{ overflowWrap: 'anywhere' }}>{form.reviewer} · {form.reason}</Typography>}
    </Alert>}
    {success && <Alert severity="success">{t('registered')}</Alert>}
    {readonly && message === 'already_submitted' && <Alert severity="info">{t('already_submitted')}</Alert>}
    {welcome && <Alert severity="success">{t('welcome')}</Alert>}
    {form.legacy && <Stack gap={1}>{[form.legacy.experience, form.legacy.plans].map((value, i) =>
      value && <Typography key={i} sx={{ overflowWrap: 'anywhere' }}>{value}</Typography>)}</Stack>}
    {status === 'approved' ? <Button component={Link} href="/studio/">{t('studio')}</Button>
      : status === 'disabled' || status === 'blocked' ? <Button component={Link} href="/contact/">{t('help')}</Button>
      : status === 'pending_review' ? <>
        {form.has_form && summary}
        <Stack direction="row" gap={1}><Button component={Link} href="/">{t('home')}</Button>
          <Button component={Link} href={origin || '/products/'}>{t('shopBack')}</Button></Stack>
      </> : <>
        {message && message !== 'saved' && <Alert severity="warning">{t(message)}
          {['error', 'offline', 'saveFailed'].includes(message) && <>
            <Button onClick={() => void save(lastAction)}>{t('retry')}</Button>
            <Button component={Link} href={login}>{t('signin')}</Button>
          </>}
          {['conflict', 'expiredDraft'].includes(message) && <Button onClick={() => {
            if (!dirty || confirm(t('unsaved'))) setRetry(n => n + 1);
          }}>{t('retry')}</Button>}
        </Alert>}
        <ApplicationStepper step={step} completed={completed}
          busy={busy || uploading} onChange={showStep} />
        <section className={styles.card} aria-busy={busy || uploading}>
          <Typography component="h2" ref={heading} tabIndex={-1}>
            {t('step' + step)}
          </Typography>
          {review ? <><Typography fontWeight={600}>{t('review')}</Typography>{summary}</> :
            <Box component="fieldset" disabled={busy || uploading} sx={{ border: 0, p: 0, m: 0, minWidth: 0 }}>
              <SellerFields form={form} fields={fields} step={step} error={error} guide={currentGuide}
                endpoint={endpoint} change={change} onAddress={selectAddress} busy={uploading || busy} setBusy={setUploading} locations={locations} />
            </Box>}
          {step >= 3 && fee}
          {message === 'saved' && <Alert severity="success">{t('saved')}</Alert>}
          <Box className={styles.actions}>
            <Button variant="contained" loading={busy && lastAction !== 'draft'} disabled={!canContinue || blocked}
              onClick={() => void save(action)}>
              {t(review ? 'submit' : step === 5 ? 'review' : 'next')}
            </Button>
            <Button variant="outlined" loading={busy && lastAction === 'draft'} disabled={!canContinue}
              onClick={() => void save('draft')}>{t('save')}</Button>
            {step > 1 && <Button disabled={busy || uploading} onClick={() => showStep(review ? step : step - 1)}>
              {t('previous')}
            </Button>}
            <Button disabled={busy || uploading} onClick={() => {
              if (dirty && !confirm(t('unsaved'))) return;
              leaving.current = true;
              window.location.assign(withLocalePrefix(origin || '/', locale));
            }}>{t('cancel')}</Button>
          </Box>
        </section>
      </>}
  </Stack>;
}
