'use client';

import { useEffect, useState } from 'react';
import { Link } from '@/i18n/routing';
import { MenuItem, TextField } from '@mui/material';
import { prices, type QuoteLine } from '@/services/priceService';
import PriceBreakdown from './PriceBreakdown';
import { useTranslations } from 'next-intl';
import Button from '@mui/material/Button';
import { Box, Container, Paper, Stack, ToggleButton, Typography } from '@mui/material';
import { productImageUrl } from '@/lib/product-format';
import type { PublicRawItem } from '@/services/rawCatalogService';

export default function RawProductView({ item, locale, initial }: { item: PublicRawItem; locale: string; initial?: number }) {
  const [selected, setSelected] = useState<string | null>(item.variants?.find(v => v.id === initial)?.color_key ?? null);
  const t = useTranslations('common.rawCatalog');
  const pricing = useTranslations('common.pricing');
  const editor = useTranslations('common.editor');
  const [variantId, setVariantId] = useState(initial ?? 0);
  const [count, setCount] = useState(1);
  const [line, setLine] = useState<QuoteLine>();
  const [failed, setFailed] = useState(false);
  const variants = item.variants?.filter(v => !selected || v.color_key === selected) ?? [];
  const variant = variants.find(v => v.id === variantId) ?? variants.find(v => v.stock > 0) ?? variants[0];
  useEffect(() => {
    setLine(undefined);
    setFailed(false);
    if (!variant?.ready || !count || count > variant.stock || count < 1) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      prices.quote([{ variant_id: variant.id, quantity: count }], controller.signal).then(result => setLine(result.lines[0]))
        .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [variant, count]);
  const color = item.colors.find(option => option.key === selected);
  const photo = color?.photo || item.photo;
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return <Container maxWidth="lg" sx={{ py: { xs: 3, md: 6 } }}>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: { xs: 3, md: 5 } }}>
      <Paper variant="outlined" sx={{ borderRadius: 2, overflow: 'hidden', bgcolor: 'action.hover' }}>
        <Box component="img" key={photo} src={productImageUrl(photo, api)} alt={color?.photo ? item.name + ' · ' + color.label : item.name}
          sx={{ width: '100%', aspectRatio: '1', objectFit: 'contain', display: 'block' }}
          onError={event => {
            const fallback = productImageUrl(item.photo, api);
            if (photo !== item.photo && fallback && event.currentTarget.src !== fallback) {
              event.currentTarget.alt = item.name;
              event.currentTarget.src = fallback;
            }
          }} />
      </Paper>
      <Stack gap={2.5} justifyContent="center">
        <Typography variant="h4" component="h1">{item.name}</Typography>
        <Typography color="text.secondary" sx={{ whiteSpace: 'pre-line' }}>{item.description}</Typography>
        {item.colors.length > 0 && <Stack gap={1}>
          <Typography variant="subtitle2">{t('color')}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {item.colors.map(option => <ToggleButton key={option.key} value={option.key} selected={selected === option.key}
              onClick={() => setSelected(value => value === option.key ? null : option.key)}
              size="small" sx={{ gap: 1, textTransform: 'none' }}>
              <Box component="span" aria-hidden="true" sx={{ width: 18, height: 18, borderRadius: '50%', bgcolor: option.swatch, border: '1px solid', borderColor: 'divider' }} />
              {option.label}
            </ToggleButton>)}
          </Stack>
        </Stack>}
        {variant && <Stack gap={1}>
          {variants.length > 1 && <TextField select label={pricing('variant')} value={variant.id} onChange={event => {
            setVariantId(Number(event.target.value)); setCount(1);
          }}>
            {variants.map(v => <MenuItem key={v.id} value={v.id}>{item.colors.find(c => c.key === v.color_key)?.label} {v.label}</MenuItem>)}
          </TextField>}
          {variant.ready && variant.stock > 0 && <TextField type="number" label={pricing('quantity')} value={count} error={count > variant.stock || count < 1}
            onChange={event => setCount(Number(event.target.value))} slotProps={{ htmlInput: { min: 1, max: variant.stock, step: 1 } }} />}
          {line ? <PriceBreakdown line={line} /> : <Typography>{variant.price.toLocaleString(locale)} {pricing('toman')}</Typography>}
          {!variant.ready && <Typography>{pricing('incomplete')}</Typography>}
          {failed && <Typography role="alert">{pricing('error')}</Typography>}
        </Stack>}
        {variant && <Stack direction="row" gap={1} flexWrap="wrap">
          <Button component={Link} variant="contained" href={'/editor/?model=' + encodeURIComponent(item.slug) + '&variant=' + variant.id}>{editor('start')}</Button>
          <Button component={Link} variant="outlined" href={'/editor/?model=' + encodeURIComponent(item.slug) + '&variant=' + variant.id + '&upload=1'}>{editor('readyFile')}</Button>
        </Stack>}
        {Object.entries(item.specifications ?? {}).map(([field, value]) => <Typography key={field}>{field} · {value}</Typography>)}
        {item.category_defaults?.days != null && <Typography>{t('days', { days: item.category_defaults.days })}</Typography>}
        {item.category_defaults?.sizes && <Typography sx={{ whiteSpace: 'pre-line' }}>{item.category_defaults.sizes}</Typography>}
        {item.category_defaults?.notes && <Typography sx={{ whiteSpace: 'pre-line' }}>{item.category_defaults.notes}</Typography>}
        {item.print_training && <Button href={api + item.print_training} download>{t('training')}</Button>}
        {item.guides?.map(guide => <Button key={guide.url} href={api + guide.url} download>{t('guide', { name: guide.name })}</Button>)}
      </Stack>
    </Box>
  </Container>;
}
