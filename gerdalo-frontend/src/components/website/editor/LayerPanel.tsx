import { useRef } from 'react';
import { Box, Button, IconButton, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { ArrowDownward, ArrowUpward, ContentCopy, DeleteOutline, Lock, LockOpen } from '@mui/icons-material';
import { quality, type Catalog, type Layer } from '@/lib/editor';
import { Art } from './Surface';
import type { Workspace } from './useDesign';

export function Quality({ work, layer, catalog }: { work: Workspace; layer: Layer; catalog: Catalog }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.editor');
  const locale = useLocale();
  const { area } = work;
  const ppi = quality(layer, area);
  const cm = (n: number) => (n / 10).toLocaleString(locale, { maximumFractionDigits: 1 });
  return <Stack>
    {!!area.width_mm && <Typography variant="caption" dir="ltr">{cm(layer.width * area.width_mm)} × {cm(layer.height * area.height_mm)} {interfaceText("centimetres")}</Typography>}
    {ppi != null && <Typography variant="caption" role={ppi < catalog.minimum ? 'alert' : undefined}
      color={ppi < catalog.minimum ? 'error' : ppi < catalog.warning ? 'warning.main' : 'success.main'}>
      {Math.floor(ppi)} {interfaceText("ppiSeparator")} {t(ppi < catalog.minimum ? 'blocked' : ppi < catalog.warning ? 'low' : ppi < 300 ? 'medium' : 'good')}
    </Typography>}
  </Stack>;
}

export function LayerPanel({ work, catalog, edit }: { work: Workspace; catalog: Catalog; edit: (id: string) => void }) {
  const t = useTranslations('common.editor');
  const drag = useRef(-1);
  const touch = useRef<number | null>(null);
  const areas = work.design.model.areas;
  return <Stack gap={1}>
    {!work.layers.length && <Typography>{t('empty')}</Typography>}
    {work.layers.map((l, i) => <Box key={l.id} data-order={i} draggable={!l.locked} onDragStart={() => { drag.current = i; }}
      onDragOver={e => e.preventDefault()} onDrop={e => {
        if (drag.current < 0) return;
        e.preventDefault();
        work.order(drag.current, i);
        drag.current = -1;
      }} onDragEnd={() => { drag.current = -1; }}
      sx={{ p: 1, border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }}>
      <Button fullWidth onClick={() => edit(l.id)} sx={{ gap: 1, justifyContent: 'start' }}>
        <Box sx={{ width: 52, height: 52, flexShrink: 0 }}><Art layer={l} /></Box>
        <Typography sx={{ overflowWrap: 'anywhere' }}>{t(l.kind === 'image' ? 'upload' : l.kind)} · {l.name}</Typography>
      </Button>
      <Quality work={work} layer={l} catalog={catalog} />
      <Stack direction="row" flexWrap="wrap">
        <Box aria-label={t('layers')} sx={{ display: { xs: 'grid', md: 'none' }, placeItems: 'center', width: 44, touchAction: 'none' }}
          onPointerDown={e => {
            if (l.locked) return;
            touch.current = i;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerCancel={() => { touch.current = null; }}
          onPointerUp={e => {
            if (touch.current == null) return;
            const target = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-order]');
            if (target) work.order(touch.current, Number(target.dataset.order));
            touch.current = null;
          }}>☰</Box>
        <IconButton aria-label={t(l.locked ? 'unlock' : 'lock')} onClick={() => work.update({ ...l, locked: !l.locked })}>
          {l.locked ? <Lock /> : <LockOpen />}
        </IconButton>
        <IconButton aria-label={t('copy')} onClick={() => work.copy(l)}><ContentCopy /></IconButton>
        <IconButton aria-label={t('remove')} disabled={l.locked} onClick={() => work.remove(l)}><DeleteOutline /></IconButton>
        <IconButton aria-label={t('forward')} disabled={l.locked || i === work.layers.length - 1} onClick={() => work.order(i, i + 1)}><ArrowUpward /></IconButton>
        <IconButton aria-label={t('backward')} disabled={l.locked || !i} onClick={() => work.order(i, i - 1)}><ArrowDownward /></IconButton>
      </Stack>
      {areas.length > 1 && <TextField select size="small" fullWidth value="" label={t('other')}
        onChange={e => work.copy(l, Number(e.target.value))}>
        {areas.map((a, index) => index !== work.page && <MenuItem key={index} value={index}>{a.name}</MenuItem>)}
      </TextField>}
    </Box>)}
  </Stack>;
}
