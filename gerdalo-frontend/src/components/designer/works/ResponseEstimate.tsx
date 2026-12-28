'use client';
import { Typography } from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import type { ResponseEstimate } from '@/services/studioWorks';

export default function ResponseEstimate({ estimate }: { estimate: ResponseEstimate }) {
  const t = useTranslations('studio');
  const format = useFormatter();
  const date = format.dateTime(new Date(estimate.date + 'T12:00:00Z'), {
    timeZone: 'Asia/Tehran', year: 'numeric', month: 'long', day: 'numeric',
  });
  return <Typography>{t('responseEstimate', { days: estimate.days, date })}</Typography>;
}
