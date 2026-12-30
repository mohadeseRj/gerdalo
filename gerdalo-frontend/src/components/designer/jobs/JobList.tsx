'use client';

import { Alert, Box, Button, Chip, LinearProgress, Pagination, Paper, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { Link } from '@/i18n/routing';
import { productImageUrl } from '@/lib/product-format';
import { studioJobs, type StudioList } from '@/services/designJobService';
import AcceptsToggle from './AcceptsToggle';
import { useJobFormat } from './useJobFormat';

/** The jobs the team has referred to this designer (F-354 to F-356). */
export default function JobList() {
  const t = useTranslations('studio.customJobs');
  const format = useJobFormat();
  const [page, setPage] = useState(1);
  const [retry, setRetry] = useState(0);
  const [data, setData] = useState<StudioList>();
  const [failed, setFailed] = useState(false);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    studioJobs.list(format.locale, page, controller.signal).then(setData)
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [format.locale, page, retry]);

  return <Stack gap={2} sx={{ pb: 8 }}>
    <Typography variant="h5" component="h1">{t('title')}</Typography>
    {failed && <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('loadError')}</Alert>}
    {!data && !failed && <LinearProgress aria-label={t('loading')} />}
    {data && <>
      <Paper variant="outlined" sx={{ p: 2 }}><AcceptsToggle accepts={data.accepts} /></Paper>
      {!data.data.length && <Alert severity="info">{t('empty')}</Alert>}
      <Stack component="ul" gap={2} sx={{ listStyle: 'none', m: 0, p: 0 }}>
        {data.data.map(job => {
          const image = productImageUrl(job.image, api);
          return <Paper component="li" key={job.id} variant="outlined" sx={{ p: 2 }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} alignItems={{ sm: 'center' }}>
              <Box sx={{ width: 56, height: 56, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                {image && <Box component="img" src={image} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
              </Box>
              <Stack gap={0.5} sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center">
                  <Typography fontWeight={700}>{t('number', { number: format.number(job.id) })} · {job.product}</Typography>
                  {job.urgent && <Chip size="small" label={t('urgent')} sx={{ bgcolor: 'var(--yellow-500)', color: 'var(--on-yellow)' }} />}
                  <Chip size="small" variant="outlined" label={t(`statuses.${job.status}`)} />
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  {job.status === 'new' ? t('answerDue', { date: format.date(job.answer_due) }) : t('deadline', { date: format.date(job.deadline) })}
                  {' · '}{job.fee === null ? t('feeOutside') : t('fee', { price: format.number(job.fee) })}
                </Typography>
              </Stack>
              <Button component={Link} href={`/studio/jobs/${job.id}/`} variant="outlined">{t('open')}</Button>
            </Stack>
          </Paper>;
        })}
      </Stack>
      {data.last_page > 1 && <Pagination count={data.last_page} page={data.current_page} onChange={(_, value) => { setData(undefined); setPage(value); }} />}
    </>}
  </Stack>;
}
