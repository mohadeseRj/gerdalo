'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogTitle, IconButton, LinearProgress, Stack, Typography } from '@mui/material';
import { Close, Undo, Redo, LayersOutlined, TextFields, CloudUploadOutlined, ImageOutlined, GridView, Checkroom, Add, PanToolOutlined, Fullscreen, GridOn, DeleteOutline } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import apiClient from '@/lib/api-client';
import { layer, photo, type Catalog, type Design, type Layer, type Model } from '@/lib/editor';
import { prices, type QuoteLine } from '@/services/priceService';
import PriceBreakdown from '../products/PriceBreakdown';
import { builtins, studio } from './library';
import { Controls, FontStyles } from './Controls';
import { Picker, ProductPanel, Swap } from './ProductPanel';
import { LayerPanel, Quality } from './LayerPanel';
import { LibraryPanel } from './LibraryPanel';
import { useUploads } from './Uploads';
import { useDesign } from './useDesign';
import Surface from './Surface';

type Props = { initial: string; variantId: number; upload: boolean; sample?: string; art?: string };
const icons = { product: Checkroom, upload: CloudUploadOutlined, text: TextFields, graphic: ImageOutlined, template: GridView, layers: LayersOutlined };
type Panel = keyof typeof icons | 'more' | 'edit';
const panels = Object.keys(icons) as (keyof typeof icons)[];
const options = { publicRequest: true, cache: 'no-store' } as const;

export default function Editor(props: Props) {
  const t = useTranslations('common.editor');
  const studioText = useTranslations('common.website.home.studio');
  const locale = useLocale();
  const [catalog, setCatalog] = useState<Catalog>();
  const [design, setDesign] = useState<Design>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const load = useCallback(async (slug: string) => {
    const model = await apiClient<Model>('/v1/editor/' + encodeURIComponent(slug) + '?locale=' + locale, options);
    if (!model.variants.length) throw new Error();
    if (!model.areas.length) model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
    return model;
  }, [locale, t]);
  useEffect(() => {
    let cancelled = false;
    const controller = new AbortController();
    async function init() {
      const data = await apiClient<Catalog>('/v1/editor?locale=' + locale, { ...options, signal: controller.signal });
      if (cancelled) return;
      setCatalog({ ...data, tools: [...data.tools, ...builtins] });
      const example = studio(props.sample, props.art);
      if (example) {
        const model = example.model;
        model.name = studioText('products.' + props.sample);
        model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
        const art = layer('graphic', studioText('designs.' + props.art), model.areas[0]);
        setDesign({ model, variant: model.variants[0], pages: [[{ ...art, src: example.src, x: example.x, y: example.y,
          width: example.size, height: example.size }]] });
      } else if (props.initial) {
        const model = await load(props.initial);
        if (!cancelled) setDesign({ model, variant: model.variants.find(v => v.id === props.variantId) ?? model.variants.find(v => v.stock > 0) ?? model.variants[0],
          pages: model.areas.map(() => []) });
      }
    }
    setBusy(true);
    setError(false);
    init().catch(() => { if (!cancelled) setError(true); }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [locale, props.initial, props.variantId, props.sample, props.art, retry, load, studioText, t]);
  async function pick(slug: string) {
    setBusy(true);
    setError(false);
    try {
      const model = await load(slug);
      setDesign({ model, variant: model.variants.find(v => v.stock > 0) ?? model.variants[0], pages: model.areas.map(() => []) });
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (design && catalog) return <Canvas initial={design} catalog={catalog} load={load} upload={props.upload} />;
  return <Stack gap={2} sx={{ maxWidth: 520, mx: 'auto', p: 3 }}>
    <Button component={Link} href="/">{t('close')}</Button>
    {busy ? <LinearProgress /> : <>
      {error && <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>}
      {catalog && <Picker catalog={catalog} pick={pick} />}
    </>}
  </Stack>;
}

function Canvas({ initial, catalog, load, upload }: { initial: Design; catalog: Catalog; load: (slug: string) => Promise<Model>; upload: boolean }) {
  const t = useTranslations('common.editor');
  const pricing = useTranslations('common.pricing');
  const [panel, setPanel] = useState<Panel | undefined>(upload ? 'upload' : 'product');
  const [message, setMessage] = useState('');
  const [missing, setMissing] = useState(false);
  const [swap, setSwap] = useState(false);
  const [exit, setExit] = useState(false);
  const [help, setHelp] = useState(false);
  const [online, setOnline] = useState(true);
  const [all, setAll] = useState(false);
  const [grid, setGrid] = useState(false);
  const [hand, setHand] = useState(false);
  const [frame, setFrame] = useState(false);
  const [zoom, setZoom] = useState(1);
  const [price, setPrice] = useState<QuoteLine>();
  const [failed, setFailed] = useState(false);
  const [ready, setReady] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const work = useDesign(initial, () => setMessage(t('limit')));
  const { design, active, selected, area, layers } = work;
  const { model, variant } = design;
  const current = useRef(work);
  current.current = work;
  const fontMissing = useCallback((value: boolean) => {
    setMissing(value);
    const { active, update } = current.current;
    if (value && active?.font?.startsWith('editorFont') && /\p{Script=Arabic}/u.test(active.text ?? '')) {
      update({ ...active, font: 'vazir' }, false);
    }
  }, []);
  const src = photo(model, variant, area);
  const areas = design.pages.flatMap((page, i) => page.length ? [i] : []).join(',');
  const changed = work.changed || initial.pages.some(p => p.length);
  const edit = (id?: string) => {
    work.select(id);
    setMissing(false);
    setPanel(id ? 'edit' : undefined);
    setMessage('');
  };
  function add(items: Layer[]) {
    setMessage('');
    if (work.add(items)) { setPanel('edit'); setMissing(false); setAll(false); }
  }
  const uploads = useUploads(work, catalog, online, add);
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);
  useEffect(() => {
    if (!changed) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [changed]);
  useEffect(() => {
    setPrice(undefined);
    setFailed(false);
    if (!variant.ready || !variant.stock || !online) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      prices.quote([{ variant_id: variant.id, quantity: 1, areas: areas ? areas.split(',').map(Number) : [] }], controller.signal)
        .then(r => setPrice(r.lines[0])).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [areas, online, variant]);
  useEffect(() => {
    setReady(!src);
    if (!src) return;
    const img = new Image();
    img.onload = img.onerror = () => setReady(true);
    img.src = src;
    return () => { img.onload = img.onerror = null; };
  }, [src]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (swap || exit || (e.target as HTMLElement).closest('input,textarea,[contenteditable=true]')) return;
      if ((e.ctrlKey || e.metaKey) && ['z', 'y'].includes(e.key.toLowerCase())) {
        e.preventDefault();
        work.undo(e.shiftKey || e.key.toLowerCase() === 'y');
      } else if (active && !active.locked) {
        const moves: Record<string, number[]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (e.key === 'Delete') work.remove(active);
        else if (moves[e.key]) {
          e.preventDefault();
          const [dx, dy] = moves[e.key];
          work.update({ ...active, x: active.x + dx / (area.pixel_width || 500), y: active.y + dy / (area.pixel_height || 500) });
        }
      }
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [active, work, area, swap, exit]);
  function open(key: Panel) {
    work.select(undefined);
    setAll(false);
    setMessage('');
    setPanel(panel === key ? undefined : key);
  }
  const tool = (key: keyof typeof icons) => {
    const Icon = icons[key];
    return <Button key={key} disabled={!ready || (key === 'upload' && !online)} variant={panel === key ? 'soft' : 'text'}
      onClick={() => open(key)} sx={{ flexDirection: 'column', minWidth: 64, fontSize: 12, flexShrink: 0 }}>
      <Icon />{t(key)}
    </Button>;
  };
  const nav = <Stack sx={{ gridArea: 'nav', bgcolor: 'var(--paper-0)', overflow: 'auto', flexDirection: { xs: 'row', md: 'column' },
    display: { xs: active && panel === 'edit' ? 'none' : 'flex', md: 'flex' } }}>
    {panels.map(key => <Box key={key} sx={{ display: ['product', 'upload', 'text'].includes(key) ? 'block' : { xs: 'none', md: 'block' } }}>{tool(key)}</Box>)}
    <Button onClick={() => open('more')} sx={{ display: { md: 'none' } }}><Add />{t('more')}</Button>
    <Button onClick={() => setHelp(true)} sx={{ mt: 'auto', display: { xs: 'none', md: 'flex' } }}>{t('help')}</Button>
  </Stack>;
  const panelContent = panel === 'product' ? <ProductPanel work={work} swap={() => setSwap(true)} />
    : panel === 'upload' ? uploads.panel
    : panel === 'layers' ? <LayerPanel work={work} catalog={catalog} edit={edit} />
    : panel === 'more' ? <Stack direction="row" flexWrap="wrap">{panels.slice(3).map(tool)}
      <Button onClick={() => setHelp(true)}>{t('help')}</Button></Stack>
    : panel === 'edit' && active ? <Stack gap={1}>
      <Quality work={work} layer={active} catalog={catalog} />
      <Stack direction="row" gap={1}>
        <Button onClick={() => work.update({ ...active, locked: !active.locked })}>{t(active.locked ? 'unlock' : 'lock')}</Button>
        <Button onClick={() => work.copy(active)}>{t('copy')}</Button>
        <IconButton disabled={active.locked} onClick={() => work.remove(active)} aria-label={t('remove')}><DeleteOutline /></IconButton>
      </Stack>
      {!active.locked && <Controls key={active.id} layer={active} area={area} change={patch => work.update({ ...active, ...patch })}
        tools={catalog.tools} missing={missing} />}
    </Stack>
    : panel && panel !== 'edit' ? <LibraryPanel key={panel} kind={panel} tools={catalog.tools} work={work} onAdd={add} /> : null;
  return <Box ref={root} sx={{
    height: '100dvh', display: 'grid', overflow: 'hidden', bgcolor: 'var(--paper-100)',
    gridTemplateColumns: { xs: 'minmax(0,1fr)', md: '86px ' + (panelContent ? '340px ' : '') + 'minmax(0,1fr)' },
    gridTemplateRows: { xs: 'auto minmax(0,1fr) auto auto auto', md: 'auto minmax(0,1fr) auto' },
    gridTemplateAreas: { xs: '"top" "work" "tools" "nav" "bottom"', md: panelContent
      ? '"top top top" "nav tools work" "bottom bottom bottom"' : '"top top" "nav work" "bottom bottom"' },
    '& button': { minHeight: 44 },
  }} onDragOver={e => e.preventDefault()} onDrop={e => {
    if (!e.dataTransfer.files.length) return;
    e.preventDefault();
    if (!online || !ready) return;
    setPanel('upload');
    void uploads.upload(e.dataTransfer.files[0]);
  }}>
    <FontStyles tools={catalog.tools} />
    <Stack direction="row" alignItems="center" sx={{ gridArea: 'top', px: 1.5, py: .5, bgcolor: 'var(--paper-0)', gap: 1 }}>
      <Typography noWrap fontWeight={700} sx={{ flex: 1 }}>{model.name}</Typography>
      {changed && <Typography variant="caption" sx={{ display: { xs: 'none', md: 'block' } }}>{t('dirty')}</Typography>}
      <IconButton aria-label={t('undo')} disabled={!work.canUndo} onClick={() => work.undo()}><Undo /></IconButton>
      <IconButton aria-label={t('redo')} disabled={!work.canRedo} onClick={() => work.undo(true)}><Redo /></IconButton>
      <IconButton aria-label={t('close')} onClick={() => setExit(true)}><Close /></IconButton>
    </Stack>
    {nav}
    {panelContent && <Stack sx={{ gridArea: 'tools', bgcolor: 'var(--paper-0)', p: 1.5, overflow: 'auto', minHeight: 0, maxHeight: { xs: '35dvh', md: 'none' } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography fontWeight={700}>{t(panel!)}</Typography>
        <IconButton aria-label={t('close')} onClick={() => edit()}><Close /></IconButton>
      </Stack>
      {panelContent}
    </Stack>}
    <Stack sx={{ gridArea: 'work', minHeight: 0, minWidth: 0 }}>
      <Stack direction="row" sx={{ overflowX: 'auto', flexShrink: 0, justifyContent: 'safe center' }}>
        {model.areas.map((a, i) => <Button key={i} sx={{ flexShrink: 0 }} variant={!all && work.page === i ? 'soft' : 'text'}
          onClick={() => { work.changePage(i); setAll(false); setPanel('product'); setZoom(1); }}>
          {a.name}{design.pages[i].length ? ' •' : ''}
        </Button>)}
        {model.areas.length > 1 && <Button onClick={() => setAll(true)}>{t('all')}</Button>}
      </Stack>
      {!area.width_mm && <Typography variant="caption" textAlign="center">{t('noArea')}</Typography>}
      {!online && <Alert severity="warning">{t('offline')}</Alert>}
      {message && <Alert severity="warning" onClose={() => setMessage('')}>{message}</Alert>}
      {!ready && <LinearProgress />}
      {all ? <Box sx={{ flex: 1, overflow: 'auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(150px,1fr))' }}>
        {model.areas.map((a, i) => <Button key={i} onClick={() => { work.changePage(i); setAll(false); setPanel('product'); }}
          sx={{ height: 220, flexDirection: 'column' }}>
          <Surface area={a} layers={design.pages[i]} small src={photo(model, variant, a)} />{a.name}
        </Button>)}
      </Box> : <Box sx={{ flex: 1, minHeight: 0 }}>
        <Surface key={src + ':' + work.page + ':' + frame} area={area} layers={layers} selected={selected}
          select={edit} update={work.update} src={src} grid={grid} frameOnly={frame} zoom={zoom} hand={hand}
          upload={online && ready ? () => setPanel('upload') : undefined} missing={fontMissing} />
      </Box>}
      <Stack direction="row" alignItems="center" sx={{ overflowX: 'auto', flexShrink: 0, justifyContent: 'safe center' }}>
        <IconButton aria-label={t('hand')} color={hand ? 'primary' : 'default'} onClick={() => setHand(!hand)}><PanToolOutlined /></IconButton>
        <Button onClick={() => setZoom(Math.max(.5, zoom - .25))}>−</Button>
        <Button onClick={() => setZoom(1)}>{zoom * 100}%</Button>
        <Button onClick={() => setZoom(Math.min(4, zoom + .25))}>+</Button>
        <IconButton aria-label={t('grid')} onClick={() => setGrid(!grid)}><GridOn /></IconButton>
        <Button sx={{ flexShrink: 0 }} onClick={() => setFrame(!frame)}>{t(frame ? 'photo' : 'frame')}</Button>
        <IconButton aria-label={t('full')} onClick={() => {
          if (document.fullscreenElement) void document.exitFullscreen();
          else void root.current?.requestFullscreen?.();
        }}><Fullscreen /></IconButton>
      </Stack>
    </Stack>
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ gridArea: 'bottom', bgcolor: 'var(--paper-0)', px: 2, minHeight: 48 }}>
      {price ? <PriceBreakdown line={price} /> : <Typography variant="body2">{!model.slug ? '' : !variant.stock ? t('stock') :
        !variant.ready ? pricing('incomplete') : failed ? pricing('error') : '…'}</Typography>}
      <Button onClick={() => open('layers')}>{t('layers')} · {layers.length}/20</Button>
    </Stack>
    {swap && <Swap catalog={catalog} work={work} load={load} close={() => setSwap(false)} />}
    <Dialog open={help} onClose={() => setHelp(false)}>
      <DialogTitle>{t('help')}</DialogTitle>
      <Typography sx={{ px: 3 }}>{t('gestures')}</Typography>
      <DialogActions><Button onClick={() => setHelp(false)}>{t('close')}</Button></DialogActions>
    </Dialog>
    <Dialog open={exit} onClose={() => setExit(false)}>
      <DialogTitle>{t(changed ? 'unsaved' : 'close')}</DialogTitle>
      <DialogActions><Button onClick={() => setExit(false)}>{t('cancel')}</Button>
        <Button component={Link} href="/" variant="contained">{t('exit')}</Button></DialogActions>
    </Dialog>
  </Box>;
}
