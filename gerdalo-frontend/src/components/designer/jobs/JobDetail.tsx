'use client';

import { Alert, Box, Button, Chip, LinearProgress, Paper, Stack, TextField, Typography } from '@mui/material';
import { notFound } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import AuthImage from '@/components/common/AuthImage';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { studioJobs, studioPath, type StudioJobDetail } from '@/services/designJobService';
import { useJobFormat } from './useJobFormat';
import PrintTemplate from '../PrintTemplate';
import VersionForm from './VersionForm';

const Section = ({ title, children }: { title: string; children: ReactNode }) => <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
  <Stack gap={1.5}><Typography variant="h6" component="h2">{title}</Typography>{children}</Stack>
</Paper>;

/** Keeps a Latin size or a Persian name from reordering its neighbours. */
const isolate = (text: string | null) => `\u2068${text}\u2069`;

/** One referred job: brief, places, versions and questions. Nothing about the customer is here (F-355). */
export default function JobDetail({ id }: { id: number }) {
  const t = useTranslations('studio.customJobs');
  const format = useJobFormat();
  const [job, setJob] = useState<StudioJobDetail>();
  const [failed, setFailed] = useState<'load' | 'missing'>();
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ severity: 'error' | 'success'; key: string }>();
  const [reason, setReason] = useState('');
  const [question, setQuestion] = useState('');
  const path = `${studioPath(format.locale)}/jobs/${id}`;

  useEffect(() => {
    const controller = new AbortController();
    setFailed(undefined);
    studioJobs.show(format.locale, id, controller.signal).then(setJob).catch(error => {
      if (!controller.signal.aborted) setFailed(error instanceof ApiError && error.status === 404 ? 'missing' : 'load');
    });
    return () => controller.abort();
  }, [format.locale, id, retry]);

  async function act(action: string, body?: unknown, done?: string) {
    setBusy(true);
    setMessage(undefined);
    try {
      await studioJobs.send(format.locale, `jobs/${id}/${action}`, body);
      if (done) setMessage({ severity: 'success', key: done });
      setQuestion('');
    } catch (error) {
      setMessage({ severity: 'error', key: error instanceof ApiError && error.status === 409 ? 'changed' : 'actionError' });
    } finally {
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  if (failed === 'missing') notFound();
  if (!job) return failed ? <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('loadError')}</Alert>
    : <LinearProgress aria-label={t('loading')} />;
  const working = job.status === 'designing' || job.status === 'changes';
  const open = working || job.status === 'review';
  const change = job.status === 'changes' ? job.versions?.[0]?.comment : null;

  return <Stack gap={2} sx={{ pb: 8 }}>
    <Button component={Link} href="/studio/jobs/" sx={{ alignSelf: 'flex-start' }}>{t('back')}</Button>
    <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
      <Typography variant="h5" component="h1">{t('number', { number: format.number(job.id) })} · {job.product}</Typography>
      {job.urgent && <Chip size="small" label={t('urgent')} sx={{ bgcolor: 'var(--yellow-500)', color: 'var(--on-yellow)' }} />}
      <Chip size="small" variant="outlined" label={t(`statuses.${job.status}`)} />
    </Stack>
    <Typography variant="body2" color="text.secondary">
      {t('deadline', { date: format.date(job.deadline) })} · {job.fee === null ? t('feeOutside') : t('fee', { price: format.number(job.fee) })}
    </Typography>
    {message && <Alert severity={message.severity}>{t(message.key)}</Alert>}
    {job.status !== 'designing' && <Alert severity={job.status === 'approved' ? 'success' : job.status === 'changes' ? 'warning' : 'info'}>
      {t(`notes.${job.status}`, { date: format.date(job.answer_due) })}
      {change && <Typography variant="body2" fontWeight={700} sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{change}</Typography>}
    </Alert>}

    {job.status === 'new' && <Section title={t('answer')}>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button variant="contained" disabled={busy} onClick={() => void act('accept', undefined, 'accepted')}>{t('accept')}</Button>
      </Stack>
      <TextField label={t('rejectReason')} value={reason} onChange={event => setReason(event.target.value)} inputProps={{ maxLength: 500 }} />
      <Button color="error" disabled={busy} sx={{ alignSelf: 'flex-start' }} onClick={() => void act('reject', { reason }, 'rejected')}>{t('reject')}</Button>
    </Section>}

    {job.places && <Section title={t('brief')}>
      <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{job.brief}</Typography>
      {job.items?.map((item, index) => <Typography key={index} variant="body2">
        {[job.product, item.color, item.size].filter(Boolean).map(isolate).join(' · ')} · {t('quantity', { count: format.number(item.quantity) })}
      </Typography>)}
      <Typography variant="body2" fontWeight={700}>{t('places')}</Typography>
      {job.model_id && job.places.map(place => <PrintTemplate key={place.index} model={job.model_id!} area={place} index={place.index} />)}
      {job.places.map(place => <Typography key={place.index} variant="body2">
        {t('placeSize', { place: isolate(place.name), width: format.number(place.width_mm / 10), height: format.number(place.height_mm / 10) })}
      </Typography>)}
      {!!job.references?.length && <>
        <Typography variant="body2" fontWeight={700}>{t('references')}</Typography>
        <Stack direction="row" gap={1.5} flexWrap="wrap">
          {job.references.map(reference => <AuthImage key={reference} path={`${path}/references/${reference}`} alt={t('references')} />)}
        </Stack>
      </>}
    </Section>}

    {working && job.places && job.limits && <Section title={t('newVersion')}>
      <VersionForm key={job.versions?.length ?? 0} job={job.id} places={job.places} limits={job.limits}
        onSent={() => { setMessage({ severity: 'success', key: 'sent' }); setRetry(value => value + 1); }}
        onStale={() => { setMessage({ severity: 'error', key: 'changed' }); setRetry(value => value + 1); }} />
    </Section>}

    {!!job.versions?.length && <Section title={t('versions')}>
      {job.versions.map(version => <Box key={version.id} sx={{ borderBottom: '1px solid var(--line)', pb: 1.5 }}>
        <Typography fontWeight={700}>{t('version', { number: format.number(version.number) })}</Typography>
        <Typography variant="body2" color="text.secondary">{format.date(version.created_at)}</Typography>
        {version.note && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{version.note}</Typography>}
        {version.comment && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{t('comment', { comment: version.comment })}</Typography>}
        <Stack direction="row" gap={1.5} flexWrap="wrap" mt={1}>
          <AuthImage path={`${path}/versions/${version.id}/preview`} alt={t('preview')} />
          {version.places.map(place => <AuthImage key={place} path={`${path}/versions/${version.id}/${place}`}
            alt={job.places?.find(item => item.index === place)?.name ?? ''} />)}
        </Stack>
      </Box>)}
    </Section>}

    {(open || !!job.questions?.length) && <Section title={t('questions')}>
      {job.questions?.map(item => <Box key={item.id}>
        <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{item.question}</Typography>
        <Typography variant="body2" color={item.answer ? 'text.primary' : 'text.secondary'} sx={{ overflowWrap: 'anywhere' }}>{item.answer ?? t('unanswered')}</Typography>
      </Box>)}
      {open && <>
        <TextField label={t('question')} value={question} onChange={event => setQuestion(event.target.value)} multiline minRows={2} inputProps={{ maxLength: 1000 }} />
        <Button variant="outlined" disabled={busy || !question.trim()} sx={{ alignSelf: 'flex-start' }}
          onClick={() => void act('questions', { question }, 'asked')}>{t('ask')}</Button>
      </>}
    </Section>}
  </Stack>;
}
