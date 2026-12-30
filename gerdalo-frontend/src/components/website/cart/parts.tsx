'use client';

import { joinList } from '@/lib/joinList';
import { Add, DeleteOutline, Remove } from '@mui/icons-material';
import { Box, IconButton, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';
import { cartService, type CartLine, type CartText } from '@/services/cartService';

export function useMoney() {
  const locale = useLocale();
  const list = useTranslations('common.products');
  return (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;
}

/** The address of the combination a line was added from. */
export function lineHref(line: CartText) {
  const query = new URLSearchParams();
  if (line.color_key) query.set('color', line.color_key);
  if (line.size_key) query.set('size', line.size_key);
  if (line.model) query.set('model', line.model);
  return '/products/' + encodeURIComponent(line.slug) + (query.size ? '?' + query : '');
}

export const lineOptions = (line: CartText, locale: string) => joinList([line.color, line.size, line.model].filter(Boolean), locale);

/** Ticks once a second while something counts down. */
export function useNow(active: boolean, skew: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [active]);
  return now + skew;
}

/** Product photo; a designed product shows its printed side laid on it. */
export function LineImage({ line, size = 96 }: { line: CartLine | (CartText & { id: string }); size?: number }) {
  const page = 'pages' in line ? line.pages[0]?.index : undefined;
  const [art, setArt] = useState<string>();
  const version = 'pages' in line ? line.variant_id + ':' + line.total : '';
  useEffect(() => {
    if (page === undefined) return;
    let active = true;
    let url = '';
    cartService.preview(line.id, page).then(value => {
      url = value;
      if (active) setArt(value);
      else URL.revokeObjectURL(value);
    }).catch(() => undefined);
    return () => { active = false; if (url) URL.revokeObjectURL(url); };
  }, [line.id, page, version]);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const photo = productImageUrl(line.image, api);
  const frame = line.frame ?? { x: 0, y: 0, width: 1, height: 1 };
  return <Box dir="ltr" sx={{ position: 'relative', width: size, height: size, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
    {photo && <Box component="img" src={photo} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
    {art && <Box component="img" src={art} alt="" sx={{ position: 'absolute', left: frame.x * 100 + '%', top: frame.y * 100 + '%', width: frame.width * 100 + '%', height: frame.height * 100 + '%', objectFit: 'contain' }} />}
  </Box>;
}

/** Plus and minus; at one the minus becomes the delete button. */
export function QuantityControl({ line, busy, change, remove }: {
  line: CartLine; busy: boolean; change: (quantity: number) => void; remove: () => void;
}) {
  const t = useTranslations('common.shoppingCart');
  const locale = useLocale();
  const full = !!line.problem || line.quantity >= line.max;
  return <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
    <Stack direction="row" alignItems="center" role="group" aria-label={t('quantity')}
      sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-pill)' }}>
      {line.quantity > 1
        ? <IconButton aria-label={t('decrease')} disabled={busy} onClick={() => change(line.quantity - 1)}><Remove fontSize="small" /></IconButton>
        : <IconButton aria-label={t('delete')} disabled={busy} onClick={remove}><DeleteOutline fontSize="small" /></IconButton>}
      <Typography aria-live="polite" sx={{ minWidth: 32, textAlign: 'center', fontWeight: 800 }}>{formatProductPrice(line.quantity, locale)}</Typography>
      <IconButton aria-label={t('increase')} disabled={busy || full} onClick={() => change(line.quantity + 1)}><Add fontSize="small" /></IconButton>
    </Stack>
    {!line.problem && line.quantity >= line.max && <Typography variant="caption">{t('max')}</Typography>}
  </Stack>;
}
