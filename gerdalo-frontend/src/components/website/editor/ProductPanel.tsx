import { useState } from 'react';
import { Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { movedDesign, transfer, type Catalog, type Model, type Variant } from '@/lib/editor';
import { productImageUrl } from '@/lib/product-format';
import { api } from './library';
import type { Workspace } from './useDesign';
import { editorDesigns, type EditorDesign } from '@/services/designService';

export function Picker({ catalog, pick }: { catalog: Catalog; pick: (slug: string) => void }) {
  const t = useTranslations('common.editor');
  return <Stack gap={2}>
    <Typography variant="h5">{t('choose')}</Typography>
    {!catalog.models.length && <Typography>{t('noProduct')}</Typography>}
    {catalog.models.map(m => <Button key={m.slug} variant="outlined" onClick={() => pick(m.slug)} sx={{ gap: 2, justifyContent: 'start' }}>
      <Box component="img" src={productImageUrl(m.photo, api)} alt="" sx={{ width: 72, height: 72, objectFit: 'contain' }} />
      {m.name}
    </Button>)}
  </Stack>;
}

export function ProductPanel({ work, swap }: { work: Workspace; swap: () => void }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.editor');
  const { model, variant } = work.design;
  const variants = model.variants.filter(v => v.color_key === variant.color_key);
  function set(next: Variant) { work.commit({ ...work.design, variant: next }); }
  return <Stack gap={2}>
    <Typography variant="h6">{model.name}</Typography>
    <Button variant="outlined" onClick={swap}>{t('change')}</Button>
    {!!model.colors.length && <Stack direction="row" gap={1} flexWrap="wrap">
      {model.colors.map(c => {
        const choices = model.variants.filter(v => v.color_key === c.key && v.stock > 0);
        const next = choices.find(v => v.label === variant.label) ?? choices[0];
        return <Button key={c.key} disabled={!next} onClick={() => set(next)} variant={c.key === variant.color_key ? 'outlined' : 'soft'}
          sx={{ gap: 1, textDecoration: next ? 'none' : 'line-through' }}>
          <Box sx={{ width: 20, height: 20, bgcolor: c.swatch, border: '1px solid var(--line)', borderRadius: 'var(--radius-pill)' }} />
          {c.label}
        </Button>;
      })}
    </Stack>}
    <Stack direction="row" gap={1} flexWrap="wrap">
      {variants.map(v => v.label && <Button key={v.id} variant={v.id === variant.id ? 'outlined' : 'soft'}
        disabled={v.stock <= 0} sx={{ textDecoration: v.stock <= 0 ? 'line-through' : 'none' }} onClick={() => set(v)}>{v.label}</Button>)}
    </Stack>
    {!variant.stock && model.slug && <Typography role="alert">{t('stock')}</Typography>}
    {model.category_defaults?.sizes && <details><summary>{t('sizes')}</summary>{model.category_defaults.sizes}</details>}
    <details><summary>{t('guide')}</summary>
      <Typography sx={{ whiteSpace: 'pre-wrap' }}>{model.guide || model.category_defaults?.notes}</Typography>
      {model.areas.map((a, i) => <Typography key={i}>{a.name} · {a.pixel_width} × {a.pixel_height} {interfaceText("pixels")}</Typography>)}
      {model.guides?.map(g => <Button key={g.url} href={api + g.url}>{g.name}</Button>)}
    </details>
  </Stack>;
}

export function Swap({ work, catalog, load, close }: {
  work: Workspace; catalog: Catalog; load: (slug: string) => Promise<Model>; close: () => void;
}) {
  const t = useTranslations('common.editor');
  const locale = useLocale();
  // Gallery art may move only where the same design is allowed; it takes that product's version.
  const [art, setArt] = useState<{ from: EditorDesign[]; to: EditorDesign[] }>({ from: [], to: [] });
  const moved = (design: number) => movedDesign(design, art.from, art.to);
  const [next, setNext] = useState<Model>();
  const [dest, setDest] = useState<Record<string, number>>({});
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const items = work.design.pages.flatMap((page, i) => page.map(l => ({ l, area: work.design.model.areas[i] })));
  const variant = next?.variants.find(v => v.stock > 0);
  const full = next?.areas.some((_, i) => items.filter(({ l }) => dest[l.id] === i).length > 20);
  return <Dialog open onClose={close} fullWidth>
    <DialogTitle>{t('change')}</DialogTitle>
    <DialogContent>
      {!next ? <Picker catalog={catalog} pick={slug => {
        if (busy) return;
        setBusy(true);
        Promise.all([load(slug), editorDesigns(slug, locale), editorDesigns(work.design.model.slug ?? '', locale).catch(() => [])])
          .then(([model, to, from]) => { setArt({ from, to }); setNext(model); })
          .catch(() => setError(true)).finally(() => setBusy(false));
      }} /> : <Stack gap={2}>
        <Typography>{next.name}</Typography>
        {!variant && <Typography>{t('stock')}</Typography>}
        {items.map(({ l, area }) => <Stack key={l.id} direction="row" alignItems="center" gap={1}>
          <Checkbox disabled={!!l.design && !moved(l.design)} checked={(dest[l.id] ?? -1) >= 0} slotProps={{ input: { 'aria-label': l.name } }}
            onChange={e => setDest({ ...dest, [l.id]: e.target.checked ? 0 : -1 })} />
          <Typography sx={{ flex: 1, overflowWrap: 'anywhere' }}>{area.name} · {l.name}</Typography>
          <TextField select size="small" disabled={!!l.design && !moved(l.design)} value={dest[l.id] ?? -1} onChange={e => setDest({ ...dest, [l.id]: Number(e.target.value) })}>
            <MenuItem value={-1}>—</MenuItem>
            {next.areas.map((a, i) => <MenuItem key={i} value={i}>{a.name}</MenuItem>)}
          </TextField>
        </Stack>)}
        {items.some(({ l }) => l.design && !moved(l.design)) && <Typography role="status">{t('designNotHere')}</Typography>}
        {full && <Typography role="alert">{t('limit')}</Typography>}
      </Stack>}
      {error && <Typography role="alert">{t('error')}</Typography>}
    </DialogContent>
    <DialogActions><Button onClick={close}>{t('cancel')}</Button>
      <Button variant="contained" disabled={!next || !variant || full} onClick={() => {
        if (next && variant) {
          const pages = next.areas.map((a, i) => items.filter(({ l }) => dest[l.id] === i)
            .map(({ l, area }) => ({ ...transfer(l, area, a), ...(l.design && { design: moved(l.design) }) })));
          work.commit({ model: next, variant, pages });
          work.changePage(0);
          close();
        }
      }}>{t('apply')}</Button>
    </DialogActions>
  </Dialog>;
}
