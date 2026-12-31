'use client';

import { useState } from 'react';
import { Button, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { formatProductPrice } from '@/lib/product-format';
import type { QuoteLine } from '@/services/priceService';

export default function PriceBreakdown({ line, label, detail = false, showSaving = !detail }: { line: QuoteLine; label?: string; detail?: boolean; showSaving?: boolean }) {
  const t = useTranslations('common.pricing');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const amount = (value: number) => formatProductPrice(value, locale) + ' ' + t('toman');
  return <Stack gap={detail ? 0.5 : 1} alignItems="start">
    <Button variant="text" aria-expanded={open} onClick={() => setOpen(!open)}
      sx={detail ? { p: 0, minWidth: 0, minHeight: 32, fontWeight: 800, fontSize: '1rem' } : undefined}>
      {label ?? amount(line.unit)}
    </Button>
    {showSaving && line.saving_percent > 0 && <Typography variant="body2">{t('saving', { percent: line.saving_percent })}</Typography>}
    {open && <>
      {(['production', 'design', 'platform'] as const).map(key =>
        <Typography key={key} variant="body2">{t(key)} · {amount(line.display[key])}</Typography>)}
      {line.discount > 0 && <>
        <Typography variant="body2">{t('original')} · {amount(line.original_unit)}</Typography>
        <Typography variant="body2">{t('discount')} · {amount(line.discount)}</Typography>
      </>}
      <Typography variant="body2">{t('total')} · {amount(line.total)}</Typography>
      <Typography variant="caption">{t('notice')}</Typography>
    </>}
  </Stack>;
}
