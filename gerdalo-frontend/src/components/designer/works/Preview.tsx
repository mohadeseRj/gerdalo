'use client';
import { useState, useEffect } from 'react';
import { useTranslations } from 'next-intl';
import { Box, Button, Skeleton } from '@mui/material';
import { designBlob } from '@/services/designerWorkflowService';
import Surface from '@/components/website/editor/Surface';
import { layer, clamp } from '@/lib/editor';
import { queue, studio, type Model, type Placement } from '@/services/studioWorks';

export default function Preview({ file, model, choice, admin, adjust }: {
  file?: number; model?: Model; choice?: Placement; admin?: boolean; adjust?: (data: Partial<Placement>) => void;
}) {
  const t = useTranslations('studio');
  const [retry, setRetry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [src, setSrc] = useState('');
  useEffect(() => {
    if (!file) return;
    const controller = new AbortController();
    let url = '';
    setFailed(false);
    setSrc('');
    designBlob((admin ? queue : studio) + '/preview/' + file, controller.signal).then(blob => {
      if (!controller.signal.aborted) setSrc(url = URL.createObjectURL(blob));
    }).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => { controller.abort(); URL.revokeObjectURL(url); };
  }, [admin, file, retry]);
  if (failed) return <Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>;
  const background = model?.colors[choice?.cover ?? ''] ?? Object.values(model?.colors ?? {})[0];
  const p = model?.placement;
  if (adjust && src && model?.area && model.pixels && choice) {
    const area = model.area;
    const base = layer('image', model.name, area, model.pixels.width / model.pixels.height);
    const marginX = area.safe_margin_mm / area.width_mm;
    const marginY = area.safe_margin_mm / area.height_mm;
    const fit = Math.min((1 - 2 * marginX) / base.width, (1 - 2 * marginY) / base.height);
    const width = base.width * fit * choice.scale / 100;
    const height = base.height * fit * choice.scale / 100;
    const art = { ...base, id: String(file), src, width, height,
      x: marginX + width / 2 + (1 - 2 * marginX - width) * choice.x / 100,
      y: marginY + height / 2 + (1 - 2 * marginY - height) * choice.y / 100 };
    const position = (center: number, margin: number, size: number) => {
      const range = 1 - 2 * margin - size;
      return range < 0.0001 ? 50 : clamp(100 * (center - margin - size / 2) / range, 0, 100);
    };
    return <Box sx={{ height: 320 }}>
      <Surface area={area} src={background} layers={[art]} selected={art.id} select={() => undefined}
        update={next => {
          const scale = clamp(100 * next.width / (base.width * fit), 1, 100);
          adjust({ scale, x: position(next.x, marginX, base.width * fit * scale / 100),
            y: position(next.y, marginY, base.height * fit * scale / 100) });
        }} />
    </Box>;
  }
  return <Box sx={{ position: 'relative', aspectRatio: '1', overflow: 'hidden', borderRadius: 'var(--radius-md)' }}>
    {background && <Box component="img" src={background} alt={model?.name} onError={() => setFailed(true)} sx={{ width: '100%', height: '100%' }} />}
    {src ? <Box component="img" alt="" src={src} onError={() => setFailed(true)} sx={p ? { position: 'absolute', left: p.x + '%', top: p.y + '%',
      width: p.width + '%', height: p.height + '%' } : { width: '100%', height: '100%', objectFit: 'contain' }} />
      : file && <Skeleton variant="rounded" height="100%" />}
  </Box>;
}
