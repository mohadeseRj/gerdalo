'use client';

import CheckCircleOutline from '@mui/icons-material/CheckCircleOutline';
import CloseIcon from '@mui/icons-material/Close';
import { Alert, Box, Button, Checkbox, Drawer, FormControlLabel, IconButton, LinearProgress, Slider, Stack, ToggleButton, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter } from '@/i18n/routing';
import { photo, placed, printableScale, quality, verdict, type Model, type Variant } from '@/lib/editor';
import type { RawProductPage } from '@/services/rawCatalogService';
import { decode } from '../editor/decode';
import { giveFile } from '../editor/handoff';
import Surface from '../editor/Surface';
import PrintGuide, { centimetres, formatNames } from './PrintGuide';

type Picked = { name: string; src: string; width: number; height: number; vector: boolean; whiteEdges: boolean };

/** Opaque white corners mean the picture carries its own background. */
async function whiteEdges(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 32;
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0, 32, 32);
  return [[0, 0], [31, 0], [0, 31], [31, 31]].every(([x, y]) => context.getImageData(x, y, 1, 1).data.every(value => value > 240));
}

function Step({ number, title, children }: { number: number; title: string; children: ReactNode }) {
  const locale = useLocale();
  return <Stack component="section" spacing={1.5}>
    <Typography component="h3" variant="subtitle1" fontWeight={800}>{number.toLocaleString(locale)}. {title}</Typography>
    {children}
  </Stack>;
}

/** "I have a file": area, file, check, permission, then the editor (F-165, F-166). */
export default function ReadyFilePanel({ open, onClose, item, variant, area: areaIndex, onArea, siteGuide }: {
  open: boolean; onClose: () => void; item: RawProductPage; variant: Variant; area: number; onArea: (index: number) => void; siteGuide?: string;
}) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.rawProduct');
  const editor = useTranslations('common.editor');
  const locale = useLocale();
  const router = useRouter();
  const [file, setFile] = useState<Picked>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ file: File; key: 'large' | 'invalid' | 'singlePage' }>();
  const [percent, setPercent] = useState(100);
  const [rights, setRights] = useState(false);
  const [drag, setDrag] = useState(false);
  const [online, setOnline] = useState(true);
  const area = item.areas[areaIndex] ?? item.areas[0];
  const { formats, maxKb, minimum, warning } = item.upload;

  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);
  // Another print area has another largest size.
  useEffect(() => { setPercent(100); }, [areaIndex]);

  async function pick(next?: File) {
    if (!next || busy || !area) return;
    setError(undefined);
    setRights(false);
    if (next.size > maxKb * 1024) return setError({ file: next, key: 'large' });
    setBusy(true);
    try {
      const { blob, width, height, vector } = await decode(next, formats, area);
      // The address stays valid for the editor, which is the next page.
      const src = URL.createObjectURL(blob);
      setFile({ name: next.name, src, width, height, vector, whiteEdges: await whiteEdges(src).catch(() => false) });
      setPercent(100);
    } catch (reason) {
      setError({ file: next, key: reason instanceof Error && reason.message === 'singlePage' ? 'singlePage' : 'invalid' });
    } finally { setBusy(false); }
  }

  const art = file && area && placed(file.name, area, file.width, file.height, file.vector, percent / 100);
  const ppi = art ? quality(art, area) : null;
  const state = verdict(ppi, minimum, warning);
  const largest = file && area ? Math.floor(printableScale(placed(file.name, area, file.width, file.height, file.vector), area, minimum) * 100) : 100;
  const single = item.areas.length === 1;
  let step = single ? 0 : 1;

  function proceed() {
    if (!art || !file) return;
    giveFile(item.slug, { ...art, src: file.src });
    router.push(`/editor/?model=${encodeURIComponent(item.slug)}&variant=${variant.id}&area=${areaIndex}&file=1&from=product`);
  }

  const accept = formats.flatMap(format => format === 'jpeg' ? ['.jpg', '.jpeg'] : format === 'heic' ? ['.heic', '.heif'] : ['.' + format]).join(',');
  const choose = (label: string, variantName: 'contained' | 'outlined') => <Button component="label" variant={variantName} disabled={busy}>
    {label}
    <input hidden type="file" accept={accept} onChange={event => { void pick(event.target.files?.[0]); event.target.value = ''; }} />
  </Button>;

  return <Drawer anchor="right" open={open} onClose={onClose} slotProps={{ paper: { sx: { width: { xs: '100%', sm: 480 } } } }}
    sx={{ zIndex: theme => theme.zIndex.modal }}>
    <Stack spacing={3} sx={{ p: 2.5 }} role="dialog" aria-labelledby="ready-file-title">
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography id="ready-file-title" component="h2" variant="h6" fontWeight={800}>{editor('readyFile')}</Typography>
        <IconButton aria-label={editor('close')} onClick={onClose}><CloseIcon /></IconButton>
      </Stack>
      <Box component="details">
        <Box component="summary" sx={{ cursor: 'pointer', fontWeight: 700, py: 1 }}>{t('guide')}</Box>
        <PrintGuide item={item} siteText={siteGuide} />
      </Box>

      {!single && <Step number={step} title={t('stepArea')}>
        <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t('stepArea')}>
          {item.areas.map((entry, index) => <ToggleButton key={entry.name} value={index} size="small" selected={index === areaIndex}
            onClick={() => onArea(index)} sx={{ textTransform: 'none' }}>{entry.name}</ToggleButton>)}
        </Stack>
      </Step>}

      <Step number={++step} title={t('stepFile')}>
        <Box onDragOver={event => { event.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
          onDrop={event => { event.preventDefault(); setDrag(false); void pick(event.dataTransfer.files[0]); }}
          sx={{ p: 2, textAlign: 'center', border: '2px dashed', borderColor: drag ? 'var(--ink-900)' : 'var(--line)', borderRadius: 'var(--radius-lg)' }}>
          <Stack spacing={1} alignItems="center">
            <Typography variant="body2" color="text.secondary" sx={{ display: { xs: 'none', sm: 'block' } }}>{editor('drop')}</Typography>
            {choose(file ? t('replace') : t('pick'), file ? 'outlined' : 'contained')}
            {file && <>
              <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography>
              <Button variant="text" color="error" onClick={() => { setFile(undefined); setError(undefined); setRights(false); }}>{editor('remove')}</Button>
            </>}
          </Stack>
        </Box>
      </Step>

      <Step number={++step} title={t('stepCheck')}>
        {busy && <Box role="status"><Typography variant="body2">{editor('busy')}</Typography><LinearProgress /></Box>}
        {error && <Alert severity="error" action={error.key === 'invalid' ? <Button onClick={() => void pick(error.file)}>{editor('retry')}</Button> : undefined}>
          {error.file.name} · {editor(error.key)} {t('formats', { formats: formatNames(formats, locale), size: maxKb / 1024 })}
        </Alert>}
        {!busy && !file && !error && <Typography variant="body2" color="text.secondary">{t('recommended')}</Typography>}
        {file && art && area && <>
          {state === 'good' && <Alert severity="success" icon={<CheckCircleOutline />}>{t('suitable')}</Alert>}
          {state === 'low' && <Alert severity="warning">{t('blurry')}</Alert>}
          {state === 'blocked' && <Alert severity="error" action={largest >= 1 ? <Button onClick={() => setPercent(largest)}>{t('shrink')}</Button> : undefined}>
            {t('tooSmall', { minimum })}
          </Alert>}
          {file.whiteEdges && variant.color_key !== 'white' && <Alert severity="info">{t('whiteBackground')}</Alert>}
          <Box sx={{ height: 280 }}>
            <Surface area={area} layers={[{ ...art, src: file.src }]} src={photo(item as unknown as Model, variant, area)} small />
          </Box>
          <Typography variant="body2" id="ready-file-size">
            {t('printSize')}: <bdi>{centimetres(art.width * area.width_mm, locale)} × {centimetres(art.height * area.height_mm, locale)} {interfaceText("centimetres")}</bdi>
            {ppi !== null && <> · <bdi>{Math.floor(ppi)} {interfaceText("ppi")}</bdi></>}
          </Typography>
          <Slider value={percent} min={1} max={100} aria-labelledby="ready-file-size" onChange={(_, value) => setPercent(value as number)} />
        </>}
      </Step>

      <Step number={++step} title={t('stepRights')}>
        <FormControlLabel control={<Checkbox checked={rights} disabled={!file} onChange={event => setRights(event.target.checked)} />} label={t('rights')} />
      </Step>

      <Step number={++step} title={t('stepContinue')}>
        {!online && <Alert severity="warning">{editor('offline')}</Alert>}
        <Button variant="contained" size="large" disabled={!file || busy || state === 'blocked' || !rights || !online} onClick={proceed}>{t('continue')}</Button>
      </Step>
    </Stack>
  </Drawer>;
}
