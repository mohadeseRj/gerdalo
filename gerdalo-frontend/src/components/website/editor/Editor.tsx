'use client';

import { joinList } from '@/lib/joinList';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogTitle, IconButton, LinearProgress, Stack, Typography } from '@mui/material';
import { Close, Undo, Redo, LayersOutlined, TextFields, CloudUploadOutlined, ImageOutlined, GridView, Checkroom, Add, PanToolOutlined, Fullscreen, GridOn, DeleteOutline, Collections } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { notFound } from 'next/navigation';
import { Link } from '@/i18n/routing';
import apiClient from '@/lib/api-client';
import { designIds, layer, photo, type Catalog, type Design, type Layer, type Model } from '@/lib/editor';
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
import { useCartOrder } from './CartOrder';
import Gallery from './Gallery';
import { Preview, type Output } from './Preview';
import Surface from './Surface';
import { rememberChoice, takeFile } from './handoff';
import PackDialog, { usePackOffers } from '@/components/website/design/PackDialog';
import { withLocalePrefix } from '@/lib/redirects';
import { artLayer, DesignGallery, useModelDesigns } from './DesignGallery';
import { editorDesigns } from '@/services/designService';
import { parseChoices } from '@/lib/design-selection';

type Props = { initial: string; models?: string[]; variantId: number; upload: boolean; gallery?: boolean; sample?: string; art?: string; project?: string; resume: boolean; source?: number; area?: number; file?: boolean; fromProduct?: boolean; design?: string; products?: string; line?: string; swap?: boolean; order?: number };
const icons = { product: Checkroom, upload: CloudUploadOutlined, text: TextFields, gallery: Collections, graphic: ImageOutlined, template: GridView, layers: LayersOutlined };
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
  const [notice, setNotice] = useState('');
  const [catalog, setCatalog] = useState<Catalog>();
  const [design, setDesign] = useState<Design>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(true);
  const [retry, setRetry] = useState(0);
  const load = useCallback(async (slug: string, sample?: string, project?: string) => {
    if (sample) {
      const { model } = await studio(await studioSet(locale, key => studioText(key)), sample);
      model.areas = [{ name: t('front'), width_mm: 0, height_mm: 0, pixel_width: 0, pixel_height: 0 }];
      return model;
    }
    // With a project, its own product is read even after it stopped selling.
    const path = encodeURIComponent(slug) + '?locale=' + locale;
    const model = project ? await request<Model>('/' + project + '/model/' + path)
      : await apiClient<Model>('/v1/editor/' + path, options);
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
        const restored = await restore({ ...saved!, snapshot }, load, slug => load(slug, undefined, saved!.id));
        if (cancelled) return;
        // Editing a cart line needs a fresh confirmation of what this browser saves.
        if (props.line || props.order) restored.designs = restored.designs.map(item => ({ ...item, approved: false }));
        setProject(useLocal && local.project ? { ...saved!, revision: local.project.revision } : saved);
        setUncommitted(useLocal);
        setDraft(restored);
        setDesign(restored.designs[restored.current]);
        return;
      }
      // "Start designing" on a design page: every chosen product with the designer's suggested layout.
      if (props.design && props.products) {
        const choices = parseChoices(props.products);
        const made = await Promise.all(choices.map(async choice => {
          try {
            const model = await load(choice.slug);
            const found = (await editorDesigns(choice.slug, locale, controller.signal)).find(item => item.slug === props.design);
            const variant = model.variants.find(v => v.id === choice.variant && v.stock > 0) ?? model.variants.find(v => v.stock > 0);
            if (!found || !variant) return undefined;
            const pages: Layer[][] = model.areas.map(() => []);
            pages[0] = [await artLayer(found)];
            return { model, variant, pages } as Design;
          } catch (reason) {
            if (reason instanceof ApiError && reason.status === 404) return undefined;
            throw reason;
          }
        }));
        const designs = made.filter((item): item is Design => !!item);
        if (cancelled) return;
        if (!designs.length) { setNotice('designGone'); return; }
        if (designs.length < choices.length) setNotice('removedProducts');
        setDraft({ designs, current: 0, area: 0, files: [] });
        setDesign(designs[0]);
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
          const found = (await editorDesigns(props.initial, locale, controller.signal)).find(item => item.id === props.source);
          if (found) pages[0].push(await artLayer(found));
          else if (!cancelled) setNotice('designGone');
        }
        if (!cancelled) {
          if (page) setDraft({ designs: [{ model, variant, pages }], current: 0, area: page, files: [] });
          setDesign({ model, variant, pages });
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
  }, [locale, props.initial, props.models, props.variantId, props.sample, props.art, props.project, props.resume, props.source, props.design, props.products, retry, load, studioText, t, loading, owner, start]);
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
  if (design && catalog) return <Canvas initial={design} catalog={catalog} load={load} upload={props.upload} showGallery={props.gallery} draft={draft}
    project={project} owner={owner} resume={props.resume || uncommitted} projects={projects} fromProduct={props.fromProduct} notice={notice}
    line={props.line} openSwap={props.swap} revision={props.order} />;
  return <Stack gap={2} sx={{ maxWidth: 520, mx: 'auto', p: 3 }}>
    <Button component={Link} href="/">{t('close')}</Button>
    {notice && <Alert severity="warning">{t(notice)}</Alert>}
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

function Canvas({ initial, catalog, load, upload, showGallery, draft, project, owner, resume, projects, fromProduct, notice, line, openSwap, revision }: {
  initial: Design; catalog: Catalog; load: (slug: string) => Promise<Model>; upload: boolean; showGallery?: boolean;
  draft?: Draft; project?: Project; owner: boolean; resume: boolean; projects: Project[]; fromProduct?: boolean; notice: string;
  line?: string; openSwap?: boolean; revision?: number;
}) {
  const t = useTranslations('common.editor');
  const cartText = useTranslations('common.shoppingCart');
  const orderText = useTranslations('common.accountOrders');
  const pricing = useTranslations('common.pricing');
  const [panel, setPanel] = useState<Panel | undefined>(upload ? 'upload' : showGallery ? 'gallery' : 'product');
  const [message, setMessage] = useState(notice ? t(notice) : '');
  const [dropping, setDropping] = useState<number>();
  const [missing, setMissing] = useState(false);
  const [swap, setSwap] = useState(!!openSwap);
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
  const gallery = useModelDesigns(model.slug ?? '');
  const used = designIds(design).join();
  // A design whose permission ended stays visible in the draft but cannot be ordered.
  const lost = gallery.designs ? designIds(design).filter(id => !gallery.designs!.some(item => item.id === id)) : [];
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
  // For a cart line the loaded design is saved again first, so the print and the approval match it.
  const saved = useSave(state, owner, project, resume || !!line || !!revision);
  const dirty = changed && (!owner || saved.status !== 'saved');
  const { offers } = usePackOffers(model.slug && variant.ready && variant.stock > 0 ? variant.id : undefined);
  const canPack = !!offers?.packs.length;
  const [packing, setPacking] = useState(false);
  const packText = useTranslations('common.designPacks');
  const order = useCartOrder({ state, saved, owner, line, revision, report: setMessage, repriced: next => setPrice(next) });
  function chooseItem(i: number, list = state.designs) {
    setItems(list);
    setIndex(i);
    work.restore(list[i]);
    setPreview(false);
    setOutputs(undefined);
  }
  function removeItem(i: number) {
    const list = state.designs.filter((_, position) => position !== i);
    const next = i < index ? index - 1 : Math.min(index, list.length - 1);
    setDropping(undefined);
    if (i === index) chooseItem(next, list);
    else { setItems(list); setIndex(next); }
  }
  async function register() {
    if (!area.width_mm) { setMessage(t('noArea')); return; }
    // The line being edited may hold the last pieces itself; the cart checks its stock.
    if (!variant.stock && !line && !revision) { setMessage(t('stock')); setPanel('product'); return; }
    if (!variant.ready) { setMessage(pricing('incomplete')); return; }
    if (lost.length) { setMessage(t('designLost')); return; }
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
    if (!variant.ready || (!variant.stock && !line && !revision) || !online) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      // The same artwork on two sides is one design fee.
      prices.quote([{ variant_id: variant.id, quantity: 1, areas: areas ? areas.split(',').map(Number) : [], design_ids: used ? used.split(',').map(Number) : [] }], controller.signal)
        .then(r => setPrice(r.lines[0])).catch(() => { if (!controller.signal.aborted) setFailed(true); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [areas, online, variant, used, line, revision]);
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
    if (key === 'gallery' && !model.slug) return null;
    const Icon = icons[key];
    return <Button key={key} disabled={!ready || (key === 'upload' && !online)} variant={panel === key ? 'soft' : 'text'}
      onClick={() => open(key)} sx={{ flexDirection: 'column', minWidth: { xs: 0, md: 64 }, width: { xs: '100%', md: 'auto' }, px: { xs: .5, md: 1 }, fontSize: 12, flexShrink: 0 }}>
      <Icon />{t(key)}
    </Button>;
  };
  const nav = <Stack sx={{ gridArea: 'nav', bgcolor: 'var(--paper-0)', overflow: 'auto', flexDirection: { xs: 'row', md: 'column' },
    display: { xs: active && panel === 'edit' ? 'none' : 'flex', md: 'flex' } }}>
    {panels.map(key => <Box key={key} sx={{ flex: { xs: '1 1 0', md: 'none' }, display: ['product', 'upload', 'text', 'gallery'].includes(key) ? 'block' : { xs: 'none', md: 'block' } }}>{tool(key)}</Box>)}
    <Button onClick={() => open('more')} sx={{ display: { md: 'none' }, flex: '1 1 0', minWidth: 0, px: .5 }}><Add />{t('more')}</Button>
    <Button onClick={() => setHelp(true)} sx={{ mt: 'auto', display: { xs: 'none', md: 'flex' } }}>{t('help')}</Button>
  </Stack>;
  const panelContent = panel === 'product' ? <ProductPanel work={work} swap={() => setSwap(true)} />
    : panel === 'upload' ? uploads.panel
    : panel === 'layers' ? <LayerPanel work={work} catalog={catalog} edit={edit} />
    : panel === 'gallery' ? <DesignGallery designs={gallery.designs} reload={gallery.reload} add={item => add([item])} />
    : panel === 'more' ? <Stack direction="row" flexWrap="wrap">{panels.slice(4).map(tool)}
      <Button onClick={() => setHelp(true)}>{t('help')}</Button></Stack>
    : panel === 'edit' && active ? <Stack gap={1}>
      <Quality work={work} layer={active} catalog={catalog} />
      <Stack direction="row" gap={1}>
        <Button onClick={() => work.update({ ...active, locked: !active.locked })}>{t(active.locked ? 'unlock' : 'lock')}</Button>
        <Button onClick={() => work.copy(active)}>{t('copy')}</Button>
        <IconButton disabled={active.locked} onClick={() => work.remove(active)} aria-label={t('remove')}><DeleteOutline /></IconButton>
      </Stack>
      {!active.locked && gallery.designs?.some(item => item.id === active.design) && <Button variant="outlined"
        onClick={() => work.update({ ...active, ...gallery.designs!.find(item => item.id === active.design)!.layout, angle: 0 })}>{t('suggested')}</Button>}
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
    {preview ? <Preview design={design} catalog={catalog} outputs={outputs} order={model.slug ? {
      label: revision ? orderText('sendRevision') : cartText(line ? 'update' : 'add'), busy: order.busy, run: () => {
        work.restore({ ...design, approved: true }, work.page);
        setPreview(false);
        setOutputs(undefined);
        order.request();
      },
    } : undefined} correct={(page, id) => {
      work.changePage(page);
      work.select(id);
      setPanel(id ? 'edit' : 'product');
      setPreview(false);
      setOutputs(undefined);
    }} confirm={line || revision ? undefined : () => {
      // Products are confirmed one by one; the next unconfirmed one opens.
      const list = state.designs.map((item, i) => i === index ? { ...design, approved: true } : item);
      const next = list.findIndex(item => !item.approved);
      if (next >= 0) chooseItem(next, list);
      else {
        work.restore(list[index], work.page);
        setPreview(false);
        setOutputs(undefined);
      }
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
      {lost.length > 0 && <Alert severity="warning" action={<Button onClick={() => {
        work.commit({ ...design, pages: design.pages.map(page => page.filter(item => !item.design || !lost.includes(item.design))) });
        work.select(undefined);
        setPanel('gallery');
      }}>{t('replaceDesign')}</Button>}>{t('designLost')}</Alert>}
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
      {items.length > 1 && <Stack direction="row" sx={{ overflowX: 'auto', maxWidth: '100%' }}>
        {state.designs.map((item, i) => <Stack key={item.model.slug ?? i} direction="row" alignItems="center" sx={{ flexShrink: 0 }}>
          <Button variant={i === index ? 'soft' : 'text'} disabled={i > index && !design.approved && !item.approved}
            onClick={() => chooseItem(i)} sx={{ gap: 1 }}>
            <Box component="img" src={photo(item.model, item.variant, item.model.areas[0])} alt="" sx={{ width: 40, height: 40, objectFit: 'contain' }} />
            {item.model.name}{item.approved ? ' ✓' : ''}
          </Button>
          <IconButton size="small" aria-label={t('removeProduct', { name: item.model.name })} onClick={() => setDropping(i)}><Close fontSize="small" /></IconButton>
        </Stack>)}
      </Stack>}
      {!preview && <Button onClick={() => open('layers')}>{t('layers')} · {layers.length}/20</Button>}
      {!preview && !line && !revision && canPack && <Button variant="text" disabled={!online} onClick={() => setPacking(true)}>{packText('ourDesigners')}</Button>}
      {!preview && !line && !revision && state.designs.some(item => item.approved && item.model.slug) &&
        <Button variant="outlined" loading={order.busy} disabled={!online} onClick={() => void order.start()}>{cartText('add')}</Button>}
      {!outputs && <Button variant="contained" disabled={printing || order.busy || !online || !design.pages.some(p => p.length)}
        onClick={() => void register()}>{printing ? t('busy') : line ? cartText('update') : t('register')}</Button>}
    </Stack>
    <Dialog open={dropping !== undefined} onClose={() => setDropping(undefined)}>
      <DialogTitle>{dropping !== undefined && t('removeProduct', { name: state.designs[dropping]?.model.name ?? '' })}</DialogTitle>
      <DialogActions><Button onClick={() => setDropping(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" onClick={() => removeItem(dropping!)}>{t('remove')}</Button></DialogActions>
    </Dialog>
    {order.dialogs}
    {canPack && <PackDialog open={packing} onClose={() => setPacking(false)} variant={variant.id} stock={variant.stock} name={model.name}
      combination={joinList([model.colors.find(item => item.key === variant.color_key)?.label, variant.label].filter(Boolean), locale)}
      beforeAdd={async () => !changed || !!await saved.save()} />}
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
          else location.assign(owner ? withLocalePrefix('/studio/designs/', locale) : '/');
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
        {saved.status === 'capacity' && <Button component={Link} href="/studio/designs/" target="_blank">{t('drafts')}</Button>}
        {saved.status === 'session' || saved.permission ?
          <Button onClick={saved.continueLogin}>{t('loginSave')}</Button> : <Button onClick={() => void saved.save()}>{t('retry')}</Button>}
      </DialogActions>
    </Dialog>
  </Box>;
}
