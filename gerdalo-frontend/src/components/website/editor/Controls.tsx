import { useState } from 'react';
import { Box, Button, Checkbox, MenuItem, Slider, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { arabic, bounds, clamp, fontFamily, fontFor, ratio, resize, type Area, type Layer, type Tool } from '@/lib/editor';
import { api } from './library';

function Range({ label, min, max, value, set }: { label: string; min: number; max: number; value: number; set: (value: number) => void }) {
  return <Stack direction="row" alignItems="center" gap={1.5}>
    <Slider aria-label={label} min={min} max={max} value={value} onChange={(_, n) => set(Number(n))} />
    <TextField type="number" label={label} size="small" sx={{ width: 140 }} value={Math.round(value)}
      onChange={e => set(clamp(Number(e.target.value), min, max))} />
  </Stack>;
}

export function Controls({ layer: l, area, change, tools, missing }: {
  layer: Layer; area: Area; change: (patch: Partial<Layer>) => void; tools: Tool[]; missing: boolean;
}) {
  const t = useTranslations('common.editor');
  const labels = useTranslations('common.interfaceLabels');
  const locale = useLocale();
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState('all');
  const [popular, setPopular] = useState(false);
  const fonts = [
    { key: 'vazir', label: 'Vazirmatn', popular: true },
    { key: 'quick', label: 'Quicksand', popular: true },
    { key: 'lora', label: 'Lora', popular: false },
    ...tools.filter(item => item.kind === 'font').map(item => ({ key: 'editorFont' + item.id,
      label: locale === 'fa' ? item.fa : item.en || item.fa, popular: item.popular })),
  ].filter(f => (!popular || f.popular) && (filter === 'all' || (filter === 'fa') === (f.key === 'vazir'))
    && f.label.toLowerCase().includes(query.toLowerCase())).sort((a, b) => Number(b.key === l.font) - Number(a.key === l.font));
  const { w, h } = bounds(l, area);
  const crop = l.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const fullW = l.width / (1 - crop.left - crop.right);
  const fullH = l.height / (1 - crop.top - crop.bottom);
  const textHeight = (text: string, arc: number) => {
    const aspect = Math.max(1.3, Math.min(10, text.length * .55));
    return Math.min(1, l.width * ratio(area) * (1 / aspect + Math.abs(arc) / 420));
  };
  return <Stack gap={2}>
    {l.kind === 'text' && <>
      <TextField label={t('write')} value={l.text} slotProps={{ htmlInput: { dir: 'auto', maxLength: 100 } }}
        onChange={e => change({ text: e.target.value, name: e.target.value, font: fontFor(e.target.value, l.font),
          height: textHeight(e.target.value, l.arc ?? 0) })} />
      {missing && <Button onClick={() => change({ font: 'vazir' })}>{t('missing')}</Button>}
      <Range label={t('arc')} min={-180} max={180} value={l.arc ?? 0} set={arc => change({ arc, height: textHeight(l.text ?? '', arc) })} />
      {!arabic.test(l.text ?? '') && <Range label={t('spacing')} min={0} max={60} value={l.spacing ?? 0} set={spacing => change({ spacing })} />}
      <Stack direction="row" gap={1}>
        <Button variant={!popular ? 'soft' : 'text'} onClick={() => setPopular(false)}>{t('fonts')}</Button>
        <Button variant={popular ? 'soft' : 'text'} onClick={() => setPopular(true)}>{t('popular')}</Button>
      </Stack>
      <Stack direction="row" gap={1}>
        <TextField size="small" label={t('search')} value={query} onChange={e => setQuery(e.target.value)} />
        <TextField select size="small" value={filter} onChange={e => setFilter(e.target.value)} sx={{ minWidth: 95 }}>
          <MenuItem value="all">{t('all')}</MenuItem><MenuItem value="fa">{labels("persian")}</MenuItem><MenuItem value="en">{labels("latin")}</MenuItem>
        </TextField>
      </Stack>
      <Stack direction="row" gap={1} flexWrap="wrap">
        {fonts.map(f => <Button key={f.key} variant={l.font === f.key ? 'outlined' : 'text'} sx={{ fontFamily: fontFamily(f.key) }}
          onClick={() => change({ font: fontFor(l.text ?? '', f.key) })}>{f.label}</Button>)}
      </Stack>
    </>}
    {l.color && <Stack direction="row" gap={1} alignItems="center">
      <Typography>{t('color')}</Typography>
      <input type="color" aria-label={t('color')} value={l.color} onChange={e => change({ color: e.target.value })} />
    </Stack>}
    <Range label={t('resize')} min={2} max={300} value={Math.max(l.width, l.height) * 100}
      set={v => change(resize(l, v / (Math.max(l.width, l.height) * 100)))} />
    <Range label={t('rotate')} min={-180} max={180} value={l.angle} set={angle => change({ angle })} />
    <Typography variant="subtitle2">{t('align')}</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(3,minmax(0,1fr))', gap: 1 }}>
      {Object.entries({ left: { x: w / 2 }, centerX: { x: .5 }, right: { x: 1 - w / 2 },
        top: { y: h / 2 }, centerY: { y: .5 }, bottom: { y: 1 - h / 2 } }).map(([key, patch]) =>
        <Button key={key} size="small" variant="outlined" onClick={() => change(patch)}>{t(key)}</Button>)}
    </Box>
    {l.kind === 'image' && <>
      <Stack direction="row" gap={1}>
        <Button onClick={() => change({ flipX: !l.flipX })}>{t('flipX')}</Button>
        <Button onClick={() => change({ flipY: !l.flipY })}>{t('flipY')}</Button>
      </Stack>
      {!l.design && <Typography>{t('crop')}</Typography>}
      {!l.design && (['left', 'right', 'top', 'bottom'] as const).map(edge => <Range key={edge} label={t(edge)} value={crop[edge] * 100}
        min={0} max={45} set={value => {
          const next = { ...crop, [edge]: value / 100 };
          change({ crop: next, width: fullW * (1 - next.left - next.right), height: fullH * (1 - next.top - next.bottom) });
        }} />)}
    </>}
  </Stack>;
}

export function FontStyles({ tools }: { tools: Tool[] }) {
  return <style>{tools.filter(t => t.kind === 'font' && t.asset).map(t =>
    '@font-face{font-family:editorFont' + t.id + ';src:url("' + api + t.asset + '") format("woff2");font-display:swap}').join('\n')}</style>;
}
