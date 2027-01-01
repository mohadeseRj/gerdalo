import { useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { bounds, photo, quality, type Catalog, type Design } from '@/lib/editor';
import Surface from './Surface';
import Mockup from './Mockup';
import type { Brief } from './projects';

export type Output = Brief[number] & { src: string };
export function Preview({ design, catalog, outputs, correct, confirm, order }: {
  design: Design; catalog: Catalog; outputs?: Output[]; correct: (page: number, layer?: string) => void; confirm?: () => void;
  order?: { label: string; busy: boolean; run: () => void };
}) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.editor');
  const [view, setView] = useState(0);
  const [failed, setFailed] = useState(false);
  const [allowed, setAllowed] = useState(false);
  const { model, variant, pages } = design;
  const views = model.areas.map((area, index) => ({ area, index, url: photo(model, variant, area) }));
  for (const extra of model.views.filter(v => v.color === variant.color_key)) {
    if (!views.some(v => v.url === extra.url)) views.push({ area: { ...model.areas[0], name: t(extra.side) }, index: -1, url: extra.url });
  }
  const warnings = pages.flatMap((page, i) => page.flatMap(layer => {
    const area = model.areas[i];
    const box = bounds(layer, area);
    const ppi = quality(layer, area);
    const issues = [];
    if (box.left >= 1 || box.right <= 0 || box.top >= 1 || box.bottom <= 0) issues.push('outside');
    else if (box.left < 0 || box.right > 1 || box.top < 0 || box.bottom > 1) issues.push('partial');
    if (ppi != null && ppi < catalog.warning) issues.push(ppi < catalog.minimum ? 'blocked' : 'low');
    if (layer.kind === 'text' && area.height_mm && layer.height * area.height_mm < 3) issues.push('tiny');
    return issues.map(key => ({ key, page: i, id: layer.id }));
  }));
  function render(index: number) {
    const v = views[index];
    const output = outputs?.find(p => p.page === v.index);
    const layers = output ? [{ id: 'output', name: output.name, kind: 'image' as const, src: output.src,
      x: .5, y: .5, width: 1, height: 1, angle: 0 }] : pages[v.index] ?? [];
    return <Surface small area={v.area} layers={layers} src={v.url} />;
  }
  return <Stack gap={1} sx={{ gridArea: 'work', minHeight: 0, overflowY: 'auto', p: 1.5 }}>
    <Box sx={{ flex: '1 0 240px', minHeight: 240, display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 132px' },
      gridTemplateRows: { xs: 'minmax(210px,1fr) 100px', md: 'minmax(240px,1fr)' } }}>
      {model.model3d && outputs && !failed ? <Mockup url={model.model3d} images={outputs} onError={() => setFailed(true)} /> : render(view)}
      <Stack gap={1} sx={{ overflow: 'auto', flexDirection: { xs: 'row', md: 'column' } }}>
        {views.map((v, i) => <Button key={i} variant={view === i ? 'outlined' : 'soft'} onClick={() => { setView(i); setFailed(true); }}
          sx={{ minWidth: 100, height: 100, flexShrink: 0, flexDirection: 'column' }}>
          {render(i)}{v.area.name}
        </Button>)}
      </Stack>
    </Box>
    <Typography variant="caption">{t('printColor')}</Typography>
    {warnings.map(w => <Alert key={w.key + w.id} severity={['outside', 'blocked'].includes(w.key) ? 'error' : 'warning'}
      action={<Button onClick={() => correct(w.page, w.id)}>{t('correct')}</Button>}>{t(w.key)}</Alert>)}
    {outputs && <Stack gap={1}>
      {outputs.map(p => <Typography key={p.page}>{p.name} · {p.width_cm} × {p.height_cm} {interfaceText("centimetres")}</Typography>)}
      <FormControlLabel control={<Checkbox checked={allowed} onChange={e => setAllowed(e.target.checked)} />} label={t('rights')} />
      {order && <Button variant="contained" loading={order.busy} disabled={!allowed || warnings.some(w => ['blocked', 'outside'].includes(w.key))} onClick={order.run}>{order.label}</Button>}
      {confirm && <Button variant={order ? 'outlined' : 'contained'} disabled={!allowed || warnings.some(w => ['blocked', 'outside'].includes(w.key))} onClick={confirm}>{t('confirm')}</Button>}
    </Stack>}
  </Stack>;
}
