import { useEffect, useState } from 'react';
import { Box, Button, ButtonBase, LinearProgress, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { formatProductPrice } from '@/lib/product-format';
import { id, type Layer } from '@/lib/editor';
import { editorDesigns, type EditorDesign } from '@/services/designService';
import { useWishlist } from '@/contexts/WishlistContext';
import ProductFavoriteButton from '../products/ProductFavoriteButton';
import { api } from './library';

/** A gallery design at the designer's suggested place. Only its public copy reaches the browser. */
export async function artLayer(design: EditorDesign): Promise<Layer> {
  const response = await fetch(api.replace(/\/api$/, '') + design.image, { cache: 'no-store' });
  if (!response.ok) throw new Error('design');
  const src = URL.createObjectURL(await response.blob());
  return { id: id(), kind: 'image', name: design.name, src, design: design.id, angle: 0, ...design.layout,
    pixelWidth: design.width, pixelHeight: design.height };
}

/** Designs allowed on one raw product; undefined while loading, null when they cannot be read. */
export function useModelDesigns(model: string) {
  const locale = useLocale();
  const [result, setResult] = useState<{ model: string; list: EditorDesign[] | null }>();
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!model) return;
    const controller = new AbortController();
    editorDesigns(model, locale, controller.signal).then(list => setResult({ model, list }))
      .catch(() => { if (!controller.signal.aborted) setResult({ model, list: null }); });
    return () => controller.abort();
  }, [model, locale, retry]);
  return { designs: result?.model === model ? result.list : undefined, reload: () => setRetry(value => value + 1) };
}

export function DesignGallery({ designs, reload, add }: {
  designs: EditorDesign[] | null | undefined; reload: () => void; add: (layer: Layer) => void;
}) {
  const t = useTranslations('common.editor');
  const list = useTranslations('common.products');
  const locale = useLocale();
  const { isFavorite } = useWishlist();
  const [query, setQuery] = useState('');
  const [style, setStyle] = useState(0);
  const [topic, setTopic] = useState(0);
  const [highest, setHighest] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (designs === undefined) return <LinearProgress />;
  if (designs === null) return <Stack gap={1}><Typography role="alert">{t('error')}</Typography><Button onClick={reload}>{t('retry')}</Button></Stack>;
  const options = (kind: 'style' | 'topic') => [...new Map(designs.flatMap(design => {
    const value = design.topics[kind];
    return value ? [[value.id, value.name] as const] : [];
  }))];
  const fees = [...new Set(designs.flatMap(design => design.price === null ? [] : [design.price]))].sort((a, b) => a - b);
  const price = (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;
  const shown = designs.filter(design => design.name.toLowerCase().includes(query.trim().toLowerCase())
    && (!style || design.topics.style?.id === style) && (!topic || design.topics.topic?.id === topic)
    && (!highest || (design.price !== null && design.price <= highest)))
    .sort((a, b) => Number(isFavorite('design', b.work)) - Number(isFavorite('design', a.work)));
  const select = (label: string, value: number, set: (value: number) => void, entries: (readonly [number, string])[]) =>
    <TextField select size="small" label={label} value={value} onChange={event => set(Number(event.target.value))}>
      <MenuItem value={0}>{t('all')}</MenuItem>
      {entries.map(([key, name]) => <MenuItem key={key} value={key}>{name}</MenuItem>)}
    </TextField>;
  return <Stack gap={1.5}>
    <TextField size="small" label={t('search')} value={query} onChange={event => setQuery(event.target.value)} />
    {select(t('style'), style, setStyle, options('style'))}
    {select(t('topic'), topic, setTopic, options('topic'))}
    {select(t('designPrice'), highest, setHighest, fees.map(fee => [fee, t('upTo', { price: price(fee) })] as const))}
    {failed && <Typography role="alert" color="error">{t('error')}</Typography>}
    {!shown.length && <Typography>{t('noDesigns')}</Typography>}
    <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 1 }}>
      {shown.map(design => <Box key={design.id} sx={{ position: 'relative', minWidth: 0 }}>
        <ButtonBase disabled={busy} onClick={() => {
          setBusy(true);
          setFailed(false);
          artLayer(design).then(add).catch(() => setFailed(true)).finally(() => setBusy(false));
        }} sx={{ display: 'block', width: '100%', border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', p: 0.5 }}>
          <Box component="img" src={api.replace(/\/api$/, '') + design.image} alt="" loading="lazy"
            style={{ width: '100%', height: 110 }} sx={{ objectFit: 'contain' }} />
          <Typography variant="body2" noWrap>{design.name}</Typography>
          {design.price !== null && <Typography variant="caption">{price(design.price)}</Typography>}
        </ButtonBase>
        <ProductFavoriteButton type="design" product={{ id: design.work, name: design.name }} sx={{ position: 'absolute', top: 4, insetInlineEnd: 4 }} />
      </Box>)}
    </Box>
  </Stack>;
}
