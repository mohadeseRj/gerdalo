'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogTitle, IconButton, LinearProgress, Stack, Typography } from '@mui/material';
import { Close, Undo, Redo, LayersOutlined, TextFields, CloudUploadOutlined, ImageOutlined, GridView, Checkroom, Add, PanToolOutlined, Fullscreen, GridOn, DeleteOutline } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/routing';
import apiClient from '@/lib/api-client';
import { layer, photo, type Catalog, type Design, type Layer, type Model } from '@/lib/editor';
import { prices, type QuoteLine } from '@/services/priceService';
import PriceBreakdown from '../products/PriceBreakdown';
import { builtins, studio, studioSet } from './library';
import { Controls, FontStyles } from './Controls';
import { Picker, ProductPanel, Swap } from './ProductPanel';
import { LayerPanel, Quality } from './LayerPanel';
import { LibraryPanel } from './LibraryPanel';
import { useUploads } from './Uploads';
import { useDesign } from './useDesign';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';
import { makePrint, pending, request, restore, type Project, type Draft } from './projects';
import { useSave } from './useSave';
import Gallery from './Gallery';
import { Preview, type Output } from './Preview';
import Surface from './Surface';
import { rememberChoice, takeFile } from './handoff';
import { withLocalePrefix } from '@/lib/redirects';

type Props = { initial: string; models?: string[]; variantId: number; upload: boolean; sample?: string; art?: string; project?: string; resume: boolean; source?: number; area?: number; file?: boolean; fromProduct?: boolean };
const icons = { product: Checkroom, upload: CloudUploadOutlined, text: TextFields, graphic: ImageOutlined, template: GridView, layers: LayersOutlined };
type Panel = keyof typeof icons | 'more' | 'edit';
const panels = Object.keys(icons) as (keyof typeof icons)[];
const options = { publicRequest: true, cache: 'no-store' } as const;

export default function Editor(props: Props) {
  const t = useTranslations('common.editor');
  const studioText = useTranslations('common.website.home.studio');
  const locale = useLocale();
  const { user, loading } = useAuth();
  const owner = user?.type === 'customer' || user?.type === 'designer';
  const [projects, setProjects] = useState<Project[]>([]);
  const [project, setProject] = useState<Project>();
  const [draft, setDraft] = useState<Draft>();
  const [uncommitted, setUncommitted] = useState(false);
  const [missingProject, setMissingProject] = useState(false);
  const [start, setStart] = useState(false);
  const [catalog, setCatalog] = useState<Catalog>();
  const [design, setDesign] = useState<Design>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const load = useCallback(async (slug: string, sample?: string) => {
    if (sample) {
      const { model } = await studio(await studioSet(locale, key => studioText(key)), sample);
      model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
      return model;
    }
    const model = await apiClient<Model>('/v1/editor/' + encodeURIComponent(slug) + '?locale=' + locale, options);
    if (!model.variants.length) throw new Error();
    if (!model.areas.length) model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
    return model;
  }, [locale, t, studioText]);
  useEffect(() => {
    if (loading) return;
    let cancelled = false;
    const controller = new AbortController();
    async function init() {
      const data = await apiClient<Catalog>('/v1/editor?locale=' + locale, { ...options, signal: controller.signal });
      if (cancelled) return;
      setCatalog({ ...data, tools: [...data.tools, ...builtins] });
      if (owner) {
        const list = await request<Project[]>();
        if (cancelled) return;
        setProjects(list);
        if (!props.project && !props.resume && !props.source && list.length && !start) return;
      }
      if (props.project || props.resume) {
        const local = props.resume || owner ? await pending() : undefined;
        const saved = props.project ? await request<Project>('/' + props.project) : undefined;
        const useLocal = !!local && (local.project?.id === props.project || (props.resume && !local.project));
        const snapshot = useLocal ? local.snapshot : saved?.snapshot;
        if (!snapshot) throw new ApiError(404, 'project');
        const restored = await restore({ ...saved!, snapshot }, load);
        if (cancelled) return;
        setProject(useLocal && local.project ? { ...saved!, revision: local.project.revision } : saved);
        setUncommitted(useLocal);
        setDraft(restored);
        setDesign(restored.designs[restored.current]);
        return;
      }
      if (props.sample && props.art) {
        const example = await studio(await studioSet(locale, key => studioText(key)), props.sample, props.art);
        if (cancelled) return;
        const model = example.model;
        model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
        const art = layer('graphic', example.artName, model.areas[0]);
        setDesign({ model, variant: model.variants[0], pages: [[{ ...art, src: example.src, x: example.x, y: example.y,
          width: example.size, height: example.size }]] });
      } else if (props.models?.length) {
        const slugs = [...new Set(props.models)];
        if (slugs.length > 5) throw new Error();
        const designs = await Promise.all(slugs.map(async slug => {
          const model = await load(slug);
          return { model, variant: model.variants.find(v => v.stock > 0) ?? model.variants[0], pages: model.areas.map(() => []) };
        }));
        if (!cancelled) {
          setDraft({ designs, current: 0, area: 0, files: [] });
          setDesign(designs[0]);
        }
      } else if (props.initial) {
        const model = await load(props.initial);
        const pages: Layer[][] = model.areas.map(() => []);
        const variant = model.variants.find(v => v.id === props.variantId) ?? model.variants.find(v => v.stock > 0) ?? model.variants[0];
        const page = Math.min(props.area ?? 0, model.areas.length - 1);
        const ready = props.file ? takeFile(props.initial) : undefined;
        if (ready) {
          pages[page] = [ready.layer];
          const first: Design = { model, variant, pages };
          if (!cancelled) {
            setDraft({ designs: [first], current: 0, area: page, files: [ready.layer] });
            setDesign(first);
          }
          return;
        }
        if (props.source) {
          const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
          const response = await fetch(api + '/v1/studio-gallery/' + props.source, { signal: controller.signal, cache: 'no-store' });
          if (!response.ok) throw new Error();
          const image = new Image();
          image.src = URL.createObjectURL(await response.blob());
          await image.decode();
          pages[0].push({ ...layer('image', model.name, model.areas[0], image.naturalWidth / image.naturalHeight),
            src: image.src, pixelWidth: image.naturalWidth, pixelHeight: image.naturalHeight });
        }
        if (!cancelled) {
          if (page) setDraft({ designs: [{ model, variant, pages }], current: 0, area: page, files: [] });
          setDesign({ model, variant, pages, source: props.source });
        }
      }
    }
    setBusy(true);
    setError(false);
    init().catch(reason => {
      if (!cancelled) {
        setMissingProject(reason instanceof ApiError && reason.status === 404);
        setError(true);
      }
    }).finally(() => { if (!cancelled) setBusy(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [locale, props.initial, props.models, props.variantId, props.sample, props.art, props.project, props.resume, props.source, retry, load, studioText, t, loading, owner, start]);
  async function pick(slug: string) {
    setBusy(true);
    setError(false);
    try {
      const model = await load(slug);
      setDesign({ model, variant: model.variants.find(v => v.stock > 0) ?? model.variants[0], pages: model.areas.map(() => []) });
    } catch { setError(true); }
    finally { setBusy(false); }
  }
  if (missingProject) notFound();
  if (design && catalog) return <Canvas initial={design} catalog={catalog} load={load} upload={props.upload} draft={draft}
    project={project} owner={owner} resume={props.resume || uncommitted} projects={projects} fromProduct={props.fromProduct} />;
  return <Stack gap={2} sx={{ maxWidth: 520, mx: 'auto', p: 3 }}>
    <Button component={Link} href="/">{t('close')}</Button>
    {busy ? <LinearProgress /> : <>
      {error && <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>}
      {owner && !start && !!projects.length && <>
        <Gallery projects={projects} setProjects={setProjects} embedded />
        <Button variant="contained" disabled={projects.length >= 5} onClick={() => setStart(true)}>{t('new')}</Button>
      </>}
      {catalog && (!owner || start || !projects.length) && <Picker catalog={catalog} pick={pick} />}
    </>}
  </Stack>;
}

function Canvas({ initial, catalog, load, upload, draft, project, owner, resume, projects, fromProduct }: {
  initial: Design; catalog: Catalog; load: (slug: string) => Promise<Model>; upload: boolean;
  draft?: Draft; project?: Project; owner: boolean; resume: boolean; projects: Project[]; fromProduct?: boolean;
}) {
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
  const locale = useLocale();
  const work = useDesign(initial, () => setMessage(t('limit')), draft?.area);
  const [items, setItems] = useState(draft?.designs ?? [initial]);
  const [index, setIndex] = useState(draft?.current ?? 0);
  const [preview, setPreview] = useState(false);
  const [outputs, setOutputs] = useState<Output[]>();
  const [printing, setPrinting] = useState(false);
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
  // The product page opens again with the last colour and size chosen here.
  useEffect(() => {
    if (fromProduct && model.slug) rememberChoice(model.slug, variant.id);
  }, [fromProduct, model.slug, variant.id]);
  const src = photo(model, variant, area);
  const areas = design.pages.flatMap((page, i) => page.length ? [i] : []).join(',');
  const changed = work.changed || initial.pages.some(p => p.length) || !!project;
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
  const uploads = useUploads(work, catalog, online, add, draft?.files, projects.filter(p => p.id !== project?.id));
  const state = useMemo(() => ({ designs: items.map((item, i) => i === index ? design : item),
    current: index, area: work.page, files: uploads.images }), [items, index, design, work.page, uploads.images]);
  const saved = useSave(state, owner, project, resume);
  const dirty = changed && (!owner || saved.status !== 'saved');
  function chooseItem(i: number) {
    setItems(state.designs);
    setIndex(i);
    work.restore(state.designs[i]);
    setPreview(false);
    setOutputs(undefined);
  }
  async function register() {
    if (!area.width_mm) { setMessage(t('noArea')); return; }
    if (!variant.stock) { setMessage(t('stock')); setPanel('product'); return; }
    if (!variant.ready) { setMessage(pricing('incomplete')); return; }
    setPrinting(true);
    setMessage('');
    try {
      const p = await saved.save();
      if (!p) return;
    const files = await makePrint(p, index);
      setOutputs(files.filter(file => file.item === index));
      setPreview(true);
    } catch { setMessage(t('printFailed')); }
    finally { setPrinting(false); }
  }
  useEffect(() => {
    const sync = () => setOnline(navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('offline', sync); };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);
  useEffect(() => {
    setPrice(undefined);
    setFailed(false);
    if (!variant.ready || !variant.stock || !online) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      prices.quote([{ variant_id: variant.id, quantity: 1, areas: areas ? areas.split(',').map(Number) : [], design_ids: design.source ? [design.source] : [] }], controller.signal)
        .then(r => setPrice(r.lines[0])).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [areas, online, variant, design.source]);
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
      if (swap || exit || preview || printing || (e.target as HTMLElement).closest('input,textarea,[contenteditable=true]')) return;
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
  }, [active, work, area, swap, exit, preview, printing]);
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
    gridTemplateColumns: { xs: 'minmax(0,1fr)', md: preview ? 'minmax(0,1fr)' : '86px ' + (panelContent ? '340px ' : '') + 'minmax(0,1fr)' },
    gridTemplateRows: preview ? 'auto minmax(0,1fr) auto' : { xs: 'auto minmax(0,1fr) auto auto auto', md: 'auto minmax(0,1fr) auto' },
    gridTemplateAreas: preview ? '"top" "work" "bottom"' : { xs: '"top" "work" "tools" "nav" "bottom"', md: panelContent
      ? '"top top top" "nav tools work" "bottom bottom bottom"' : '"top top" "nav work" "bottom bottom"' },
    '& button': { minHeight: 44 },
  }} onDragOver={e => e.preventDefault()} onDrop={e => {
    if (!e.dataTransfer.files.length || preview || printing) return;
    e.preventDefault();
    if (!online || !ready) return;
    setPanel('upload');
    void uploads.upload(e.dataTransfer.files[0]);
  }}>
    <FontStyles tools={catalog.tools} />
    <Stack direction="row" alignItems="center" sx={{ gridArea: 'top', px: 1.5, py: .5, bgcolor: 'var(--paper-0)', gap: 1 }}>
      <Typography noWrap fontWeight={700} sx={{ flex: 1 }}>{model.name}</Typography>
      {changed && <Button size="small" onClick={() => owner ? void saved.save() : void saved.login()}
        sx={{ fontSize: { xs: 11, md: 14 }, minWidth: 0 }}>{t(owner ? saved.status : 'loginSave')}</Button>}
      <Button disabled={!design.pages.some(p => p.length)} onClick={() => { setOutputs(undefined); setPreview(!preview); }}>
        {t(preview ? 'design' : 'preview')}
      </Button>
      <IconButton aria-label={t('undo')} disabled={!work.canUndo} onClick={() => work.undo()}><Undo /></IconButton>
      <IconButton aria-label={t('redo')} disabled={!work.canRedo} onClick={() => work.undo(true)}><Redo /></IconButton>
      <IconButton aria-label={t('close')} onClick={() => setExit(true)}><Close /></IconButton>
    </Stack>
    {!preview && nav}
    {!preview && panelContent && <Stack sx={{ gridArea: 'tools', bgcolor: 'var(--paper-0)', p: 1.5, overflow: 'auto', minHeight: 0, maxHeight: { xs: '35dvh', md: 'none' } }}>
      <Stack direction="row" alignItems="center" justifyContent="space-between">
        <Typography fontWeight={700}>{t(panel!)}</Typography>
        <IconButton aria-label={t('close')} onClick={() => edit()}><Close /></IconButton>
      </Stack>
      {panelContent}
    </Stack>}
    {preview ? <Preview design={design} catalog={catalog} outputs={outputs} correct={(page, id) => {
      work.changePage(page);
      work.select(id);
      setPanel(id ? 'edit' : 'product');
      setPreview(false);
      setOutputs(undefined);
    }} confirm={() => {
      work.restore({ ...design, approved: true }, work.page);
      setPreview(false);
      setOutputs(undefined);
      setMessage(t('confirmed'));
    }} /> : <Stack sx={{ gridArea: 'work', minHeight: 0, minWidth: 0 }}>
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
    </Stack>}
    <Stack direction="row" alignItems="center" justifyContent="space-between" sx={{ gridArea: 'bottom', bgcolor: 'var(--paper-0)', px: 2, minHeight: 48, flexWrap: 'wrap' }}>
      {price ? <PriceBreakdown line={price} /> : <Typography variant="body2">{!model.slug ? '' : !variant.stock ? t('stock') :
        !variant.ready ? pricing('incomplete') : failed ? pricing('error') : '…'}</Typography>}
      {items.length > 1 && state.designs.map((item, i) => <Button key={i} disabled={i > index && !design.approved}
        onClick={() => chooseItem(i)} sx={{ gap: 1 }}>
        <Box component="img" src={photo(item.model, item.variant, item.model.areas[0])} alt="" sx={{ width: 40, height: 40, objectFit: 'contain' }} />
        {item.model.name}{item.approved ? ' ✓' : ''}
      </Button>)}
      {!preview && <Button onClick={() => open('layers')}>{t('layers')} · {layers.length}/20</Button>}
      {!outputs && <Button variant="contained" disabled={printing || !online || !design.pages.some(p => p.length)}
        onClick={() => void register()}>{t(printing ? 'busy' : 'register')}</Button>}
    </Stack>
    {swap && <Swap catalog={catalog} work={work} load={load} close={() => setSwap(false)} />}
    <Dialog open={help} onClose={() => setHelp(false)}>
      <DialogTitle>{t('help')}</DialogTitle>
      <Typography sx={{ px: 3 }}>{t('gestures')}</Typography>
      <DialogActions><Button onClick={() => setHelp(false)}>{t('close')}</Button></DialogActions>
    </Dialog>
    <Dialog open={exit} onClose={() => setExit(false)}>
      <DialogTitle>{t(dirty ? 'unsaved' : 'close')}</DialogTitle>
      <DialogActions><Button onClick={() => setExit(false)}>{t('cancel')}</Button>
        {dirty && !owner && <Button onClick={() => void saved.login()}>{t('loginSave')}</Button>}
        <Button onClick={() => {
          if (fromProduct && model.slug) location.assign(withLocalePrefix('/products/' + encodeURIComponent(model.slug) + '/', locale));
          else if (document.referrer && new URL(document.referrer).origin === location.origin && !document.referrer.includes('/login/')) history.back();
          else location.assign(owner ? '/account/designs/' : '/');
        }} variant="contained">{t('exit')}</Button></DialogActions>
    </Dialog>
    <Dialog open={!saved.dismissed && (saved.status === 'conflict' || saved.status === 'capacity' || saved.status === 'session' || saved.permission)}
      onClose={() => saved.setDismissed(true)}>
      <DialogTitle>{t(saved.status === 'conflict' || saved.status === 'capacity' || saved.status === 'session' ? saved.status : 'failed')}</DialogTitle>
      <DialogActions>
        <Button onClick={() => saved.setDismissed(true)}>{t('cancel')}</Button>
        {saved.status === 'conflict' && <>
          <Button onClick={() => location.reload()}>{t('latest')}</Button>
          <Button disabled={saved.copy} onClick={saved.newCopy}>{t('copy')}</Button>
        </>}
        {saved.status === 'capacity' && <Button component={Link} href="/account/designs/" target="_blank">{t('drafts')}</Button>}
        {saved.status === 'session' || saved.permission ?
          <Button onClick={saved.continueLogin}>{t('loginSave')}</Button> : <Button onClick={() => void saved.save()}>{t('retry')}</Button>}
      </DialogActions>
    </Dialog>
  </Box>;
}
