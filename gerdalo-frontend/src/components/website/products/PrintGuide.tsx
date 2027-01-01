'use client';

import { joinList } from '@/lib/joinList';
import { Box, Button, Stack, Typography } from '@mui/material';
import FileDownloadOutlined from '@mui/icons-material/FileDownloadOutlined';
import { useLocale, useTranslations } from 'next-intl';
import type { RawProductPage } from '@/services/rawCatalogService';

export const centimetres = (mm: number, locale: string) => (mm / 10).toLocaleString(locale, { maximumFractionDigits: 1 });
export const formatNames = (formats: string[], locale: string) => joinList(formats.map(format => format.toUpperCase()), locale);

/** File rules of one raw model; shown on its page and beside the upload (F-167). */
export default function PrintGuide({ item, siteText }: { item: RawProductPage; siteText?: string }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.rawProduct');
  const downloads = useTranslations('common.rawCatalog');
  const locale = useLocale();
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return <Stack spacing={1} sx={{ overflowWrap: 'anywhere' }}>
    <Typography variant="body2">{t('formats', { formats: formatNames(item.upload.formats, locale), size: item.upload.maxKb / 1024 })}</Typography>
    <Box component="ul" sx={{ m: 0, ps: 2.5, listStyleType: 'disc' }}>
      {item.areas.map(area => <Typography component="li" variant="body2" key={area.name}>
        {t('areaFile', { name: area.name, width: centimetres(area.width_mm, locale), height: centimetres(area.height_mm, locale) })}{' '}
        <bdi>{area.pixel_width} × {area.pixel_height} {interfaceText("pixels")}</bdi>
      </Typography>)}
    </Box>
    <Typography variant="body2">{t('transparent')}</Typography>
    {[item.print_description, siteText].map((text, index) => text
      ? <Typography key={index} variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>{text}</Typography> : null)}
    {(!!item.guides?.length || item.print_training) && <Stack direction="row" flexWrap="wrap" gap={1}>
      {item.guides?.map(guide => <Button key={guide.url} variant="outlined" startIcon={<FileDownloadOutlined />} href={api + guide.url} download>
        {downloads('guide', { name: guide.name })}
      </Button>)}
      {item.print_training && <Button variant="text" href={api + item.print_training} download>{downloads('training')}</Button>}
    </Stack>}
  </Stack>;
}
