"use client";

import styles from './ProductDetail.module.css';
import ChevronLeft from '@mui/icons-material/ChevronLeft';
import ChevronRight from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import { Box, ButtonBase, Dialog, IconButton, Paper, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useRef, useState, type ReactNode } from 'react';
import { productImageUrl } from '@/lib/product-format';

type Image = { url: string; alt?: string; label?: string };
type Frame = { x: number; y: number; width: number; height: number };
const THUMBNAILS = 5;

export default function ProductGallery({ images, name, caption, actions, position, onPosition, frame, surface, floating = false, thumbnails = false }: {
  images: Image[]; name: string; caption?: string; actions: ReactNode;
  /** The page may drive the shown image and lay the printable frame over it. */
  position?: number; onPosition?: (index: number) => void; frame?: Frame | null;
  /** Ground behind the first image, so see-through parts of a design can be judged. */
  surface?: string; floating?: boolean; thumbnails?: boolean;
}) {
  const t = useTranslations('common.productDetail');
  const list = useTranslations('common.products');
  const locale = useLocale();
  const [own, setOwn] = useState(0);
  const active = position ?? own;
  const setActive = (index: number) => { setOwn(index); onPosition?.(index); };
  const [shape, setShape] = useState<Record<string, number>>({});
  const [broken, setBroken] = useState<string[]>([]);
  const [full, setFull] = useState(false);
  const [zoom, setZoom] = useState<string | null>(null);
  const touch = useRef<number | null>(null);
  const swiped = useRef(false);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const sources = images.map(image => ({ src: productImageUrl(image.url, api) ?? '', alt: image.alt || caption || name }));
  const index = Math.min(active, Math.max(0, sources.length - 1));
  const current = sources[index];
  const usable = current?.src && !broken.includes(current.src) ? current : sources.find(item => item.src && !broken.includes(item.src));
  const forward = locale === 'fa' ? -1 : 1;
  const ratio = usable ? shape[usable.src] : undefined;
  const label = usable ? images[sources.indexOf(usable)]?.label : undefined;
  const measure = (image: HTMLImageElement | null) => {
    if (image && usable && image.naturalHeight && !shape[usable.src]) setShape(old => ({ ...old, [usable.src]: image.naturalWidth / image.naturalHeight }));
  };
  const move = (delta: number) => setActive(sources.length ? (index + delta + sources.length) % sources.length : 0);
  const keys = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); move((event.key === 'ArrowRight' ? 1 : -1) * forward); }
    if (event.key === 'Home') { event.preventDefault(); setActive(0); }
    if (event.key === 'End') { event.preventDefault(); setActive(Math.max(0, sources.length - 1)); }
  };
  const swipe = {
    onTouchStart: (event: React.TouchEvent) => { touch.current = event.touches.length === 1 ? event.touches[0].clientX : null; swiped.current = false; },
    onTouchEnd: (event: React.TouchEvent) => {
      if (touch.current !== null) {
        const delta = touch.current - event.changedTouches[0].clientX;
        if (Math.abs(delta) > 40) { swiped.current = true; move((delta > 0 ? 1 : -1) * forward); }
      }
      touch.current = null;
    },
  };
  // Sizes go inline: the global `img { height: auto }` rule outranks sx.
  const picture = (style: object, size?: React.CSSProperties) => usable
    ? <Box component="img" src={usable.src} alt={usable.alt} onError={() => setBroken(previous => [...previous, usable.src])}
        ref={measure} onLoad={(event: React.SyntheticEvent<HTMLImageElement>) => measure(event.currentTarget)} style={size} sx={style} />
    : <Typography color="text.secondary">{list('noImage')}</Typography>;
  const Previous = locale === 'fa' ? ChevronRight : ChevronLeft;
  const Next = locale === 'fa' ? ChevronLeft : ChevronRight;

  return <Paper className={floating ? [styles.card, styles.gallery].join(' ') : undefined}
    component="section" aria-label={t('gallery')} sx={{
      p: 2, minWidth: 0, alignSelf: thumbnails ? 'stretch' : 'start', border: '1px solid var(--line)',
      borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)',
    }}>
    <Stack className={floating ? styles.actions : undefined} direction="row" justifyContent="flex-end" gap={1} sx={{ mb: 1 }}>{actions}</Stack>
    <Box className={floating ? styles.picture : undefined} tabIndex={0} role="group" aria-label={t('galleryKeys')} onKeyDown={event => {
      if (event.key === 'Enter' && usable) setFull(true);
      keys(event);
    }} {...swipe}
      onPointerDown={event => { if (event.pointerType === 'mouse') swiped.current = false; }}
      onClick={() => { if (usable && !swiped.current) setFull(true); }}
      onPointerMove={event => {
        if (event.pointerType !== 'mouse' || frame) return;
        const box = event.currentTarget.getBoundingClientRect();
        setZoom(`${((event.clientX - box.left) / box.width) * 100}% ${((event.clientY - box.top) / box.height) * 100}%`);
      }}
      onPointerLeave={() => setZoom(null)}
      sx={{
        position: 'relative', aspectRatio: floating ? '1 / 1.04' : '1', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center',
        bgcolor: index === 0 && surface ? surface : 'var(--paper-100)', borderRadius: 'var(--radius-lg)', touchAction: 'pan-y', cursor: usable ? 'zoom-in' : 'default',
        '&:focus-visible': { outline: '3px solid var(--ink-900)', outlineOffset: 3 },
      }}>
      {picture({ position: 'absolute', inset: 0, objectFit: 'contain', transform: zoom ? 'scale(2)' : 'none', transformOrigin: zoom ?? 'center' },
        { width: '100%', height: '100%' })}
      {frame && ratio && <Box aria-hidden="true" data-testid="print-frame" sx={{ position: 'absolute', pointerEvents: 'none', direction: 'ltr', aspectRatio: String(ratio), width: ratio >= 1 ? '100%' : `${ratio * 100}%` }}>
        <Box sx={{ position: 'absolute', border: '2px dashed var(--ink-900)', outline: '2px solid var(--yellow-500)', borderRadius: 'var(--radius-sm)',
          left: `${frame.x * 100}%`, top: `${frame.y * 100}%`, width: `${frame.width * 100}%`, height: `${frame.height * 100}%` }} />
      </Box>}
      {label && <Typography component="span" variant="caption" sx={{ position: 'absolute', bottom: 8, insetInlineStart: 8, px: 1, borderRadius: 'var(--radius-pill)', bgcolor: 'var(--paper-0)', border: '1px solid var(--line)', fontWeight: 700 }}>{label}</Typography>}
    </Box>
    {caption && <Typography variant="body2" sx={{ mt: 1, textAlign: 'center' }}>{caption}</Typography>}
    {sources.length > 1 && <>
      <Typography role="status" aria-live="polite" sx={{ position: 'absolute', width: '1px', height: '1px', overflow: 'hidden', clipPath: 'inset(50%)' }}>
        {t('imagePosition', { current: index + 1, total: sources.length })}
      </Typography>
      {!thumbnails && <Stack direction="row" justifyContent="center" gap={0.5} sx={{ display: { xs: 'flex', md: 'none' }, mt: 1.5 }}>
        {sources.map((item, position) => <ButtonBase key={item.src + position} aria-label={t('thumbnail', { index: position + 1 })}
          aria-current={position === index} onClick={() => setActive(position)}
          sx={{ width: 24, height: 24, '&::after': { content: '""', width: 8, height: 8, borderRadius: '50%', bgcolor: position === index ? 'var(--ink-900)' : 'var(--line)' } }} />)}
      </Stack>}
      <Box sx={{ display: thumbnails ? 'flex' : { xs: 'none', md: 'grid' },
        ...(thumbnails && { overflowX: 'auto', p: 0.75, '& > button': { flex: '0 0 auto', width: { xs: 64, md: 84 } } }),
        gridTemplateColumns: `repeat(${THUMBNAILS},minmax(0,1fr))`, gap: 1, mt: 1.5 }}>
        {sources.slice(0, thumbnails ? undefined : THUMBNAILS).map((item, position) => {
          const rest = !thumbnails && position === THUMBNAILS - 1 ? sources.length - THUMBNAILS : 0;
          return <ButtonBase key={item.src + position} aria-current={position === index}
            aria-label={rest > 0 ? t('moreImages', { count: rest }) : t('thumbnail', { index: position + 1 })}
            onClick={() => { setActive(position); if (rest > 0) setFull(true); }}
            sx={{ position: 'relative', aspectRatio: '1', overflow: 'hidden', borderRadius: 'var(--radius-sm)', bgcolor: thumbnails ? 'var(--directory-paper)' : 'var(--paper-100)',
              border: '2px solid', borderColor: position === index ? (thumbnails ? 'var(--directory-accent)' : 'var(--ink-900)') : 'var(--line)' }}>
            {item.src && !broken.includes(item.src) && <Box component="img" src={item.src} alt="" style={{ width: '100%', height: '100%' }} sx={{ objectFit: thumbnails ? 'contain' : 'cover' }} />}
            {rest > 0 && <Box component="span" sx={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', p: 0.5, bgcolor: 'var(--ink-900)', opacity: 0.8, color: 'var(--paper-0)', fontSize: 12, fontWeight: 700 }}>{t('moreImages', { count: rest })}</Box>}
          </ButtonBase>;
        })}
      </Box>
    </>}
    <Dialog fullScreen open={full} onClose={() => setFull(false)} aria-label={t('gallery')}>
      <Box onKeyDown={keys} sx={{ height: '100%', display: 'flex', flexDirection: 'column', bgcolor: 'var(--paper-0)' }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ p: 1 }}>
          <Typography>{t('imagePosition', { current: index + 1, total: sources.length })}</Typography>
          <IconButton autoFocus aria-label={t('close')} onClick={() => setFull(false)}><CloseIcon /></IconButton>
        </Stack>
        <Box {...swipe} sx={{ flex: 1, minHeight: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'auto', touchAction: 'pan-y pinch-zoom', bgcolor: index === 0 ? surface : undefined }}>
          {picture({ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' })}
        </Box>
        {sources.length > 1 && <Stack direction="row" justifyContent="center" gap={3} sx={{ p: 1 }}>
          <IconButton aria-label={t('previous')} onClick={() => move(-1)}><Previous /></IconButton>
          <IconButton aria-label={t('next')} onClick={() => move(1)}><Next /></IconButton>
        </Stack>}
      </Box>
    </Dialog>
  </Paper>;
}
