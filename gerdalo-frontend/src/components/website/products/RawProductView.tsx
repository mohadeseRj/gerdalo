'use client';

import { joinList } from '@/lib/joinList';
import CheckroomOutlined from '@mui/icons-material/CheckroomOutlined';
import CropFreeOutlined from '@mui/icons-material/CropFreeOutlined';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import {
  Alert, Box, Breadcrumbs, Button, Chip, Drawer, GlobalStyles, IconButton, Paper, Snackbar, Stack, Table, TableBody, TableCell, TableRow,
  TextField, ToggleButton, Tooltip, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import PackDialog, { usePackOffers } from '@/components/website/design/PackDialog';
import Section from '@/components/website/ds/Section';
import ProductFeedback from '@/components/website/reviews/ProductFeedback';
import { Link } from '@/i18n/routing';
import { formatProductPrice } from '@/lib/product-format';
import { changeChoice, initialVariant, type Selection } from '@/lib/variant-choice';
import { prices, type QuoteLine } from '@/services/priceService';
import type { Product, ProductPageContent } from '@/services/productService';
import type { RawProductPage } from '@/services/rawCatalogService';
import { lastChoice } from '../editor/handoff';
import PriceBreakdown from './PriceBreakdown';
import PrintGuide, { centimetres } from './PrintGuide';
import ProductCard from './ProductCard';
import ProductFavoriteButton from './ProductFavoriteButton';
import ProductGallery from './ProductGallery';
import { Expandable, SectionLinks, SizeGuide, VariantOptions, panel, prose } from './productParts';
import ProductsHubRow from './ProductsHubRow';
import ReadyFilePanel from './ReadyFilePanel';
import RestockButton from './RestockButton';

export default function RawProductView({ item, content, choice, preferred }: {
  item: RawProductPage; content: ProductPageContent; choice: { color?: string; size?: string; model?: string }; preferred?: number;
}) {
  const t = useTranslations('common.rawProduct');
  const detail = useTranslations('common.productDetail');
  const feedback = useTranslations('common.reviews');
  const list = useTranslations('common.products');
  const pricing = useTranslations('common.pricing');
  const editor = useTranslations('common.editor');
  const packText = useTranslations('common.designPacks');
  const locale = useLocale();
  const variants = item.variants.map(entry => ({
    ...entry, color: entry.color_key, size: entry.size_key ?? null, model: entry.model ?? null,
    sizeLabel: entry.size ?? '', is_purchasable: entry.ready && entry.stock > 0,
  }));
  const [variantId, setVariantId] = useState(() => initialVariant(variants, choice, preferred)?.id);
  const variant = variants.find(entry => entry.id === variantId) ?? variants[0];
  const [count, setCount] = useState(1);
  const [line, setLine] = useState<QuoteLine>();
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [position, setPosition] = useState(0);
  const [area, setArea] = useState(0);
  const [showArea, setShowArea] = useState(false);
  const [upload, setUpload] = useState(false);
  const [paths, setPaths] = useState(false);
  const [packing, setPacking] = useState(false);
  const [guide, setGuide] = useState(false);
  const [shared, setShared] = useState<string>();
  const [offline, setOffline] = useState(false);

  const colors = item.colors.filter(color => variants.some(entry => entry.color === color.key));
  const sizes = [...new Map(variants.flatMap(entry => entry.size ? [[entry.size, entry.sizeLabel] as const] : []))]
    .map(([key, label]) => ({ key, label }));
  const models = [...new Set(variants.flatMap(entry => entry.model ? [entry.model] : []))];
  const color = colors.find(entry => entry.key === variant?.color);
  const combination = joinList([color?.label, variant?.sizeLabel, variant?.model].filter(Boolean), locale);
  const soldOut = !variant || variant.stock <= 0;
  const price = (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;

  const own = item.gallery.filter(image => image.color === variant?.color);
  const generic = item.gallery.filter(image => !image.color);
  const shown = own.length ? [...own, ...generic] : generic.length ? generic : item.gallery;
  const images = shown.map(image => ({
    url: image.url, alt: joinList([item.name, color?.label].filter(Boolean), locale),
    label: image.side === 'sample' ? t('sample') : undefined,
  }));
  const current = item.areas[area] ?? item.areas[0];
  const frame = showArea && current && (shown[Math.min(position, shown.length - 1)]?.side ?? 'front') === current.side ? current.frame : undefined;
  const sizeText = (entry: RawProductPage['areas'][number]) =>
    t('dimensions', { width: centimetres(entry.width_mm, locale), height: centimetres(entry.height_mm, locale) });
  const editorHref = variant && `/editor/?model=${encodeURIComponent(item.slug)}&variant=${variant.id}&area=${area}&from=product`;

  function showSide(index: number) {
    const found = shown.findIndex(image => image.side === item.areas[index].side);
    if (found >= 0) setPosition(found);
  }
  function chooseArea(index: number) {
    setArea(index);
    setShowArea(true);
    showSide(index);
  }

  const { offers } = usePackOffers(variant?.ready && !soldOut ? variant.id : undefined);
  const canPack = !!offers?.packs.length;
  // "Let our designers do it" from elsewhere opens the pack choice once it is known to exist.
  const asked = useRef(false);
  useEffect(() => {
    if (!asked.current && canPack && new URLSearchParams(window.location.search).get('design') === 'pack') {
      asked.current = true;
      setPacking(true);
    }
  }, [canPack]);

  // The address carries the combination, so a shared link or a notice opens the same one.
  function address(next: typeof variants[number]) {
    const url = new URL(window.location.href);
    url.searchParams.delete('variant');
    for (const key of ['color', 'size', 'model'] as const) {
      if (next[key]) url.searchParams.set(key, next[key]);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, '', url);
  }
  function choose(field: keyof Selection, value: string) {
    if (!variant) return;
    const next = changeChoice(variants, variant, field, value);
    setVariantId(next.id);
    setCount(1);
    if (field === 'color') setPosition(0);
    address(next);
  }

  // Coming back from the editor, the last colour and size chosen there are shown.
  useEffect(() => {
    const restore = () => {
      const saved = lastChoice(item.slug);
      const last = variants.find(entry => entry.id === saved);
      if (last) { setVariantId(last.id); address(last); }
    };
    restore();
    window.addEventListener('pageshow', restore);
    return () => window.removeEventListener('pageshow', restore);
  }, [item.slug]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setLine(undefined);
    setQuoteFailed(false);
    if (!variant?.ready || !count || count < 1 || count > variant.stock) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      prices.quote([{ variant_id: variant.id, quantity: count }], controller.signal).then(result => setLine(result.lines[0]))
        .catch(() => { if (!controller.signal.aborted) setQuoteFailed(true); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [variant?.id, variant?.ready, variant?.stock, count, quoteRetry]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: item.name, url });
      else { await navigator.clipboard.writeText(url); setShared(detail('copied')); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShared(detail('copyFailed'));
    }
  }

  // Ordering a design from our designers is the third way, only while an allowed pack is active (F-162, F-163).
  const ways = <Stack spacing={1.5}>
    <Box>
      <Button fullWidth variant="contained" size="large" disabled={!item.areas.length} onClick={() => { setPaths(false); setUpload(true); }}>{editor('readyFile')}</Button>
      <Typography variant="caption" color="text.secondary">{t('readyFileHint')}</Typography>
    </Box>
    {editorHref && <Box>
      <Button fullWidth variant="outlined" size="large" component={Link} href={editorHref} prefetch={false}>{editor('start')}</Button>
      <Typography variant="caption" color="text.secondary">{t('selfHint')}</Typography>
      {item.designs.length > 0 && <Button fullWidth component={Link} href={`${editorHref}&panel=gallery`} prefetch={false}>{editor('fromGallery')}</Button>}
    </Box>}
    {canPack && <Box>
      <Button fullWidth variant="outlined" size="large" onClick={() => { setPaths(false); setPacking(true); }}>{packText('way')}</Button>
      <Typography variant="caption" color="text.secondary">{packText('wayHint')}</Typography>
    </Box>}
  </Stack>;

  const sections = [
    item.description && { id: 'introduction', label: detail('introduction') },
    item.specifications.length > 0 && { id: 'specifications', label: detail('specifications') },
    { id: 'print-guide', label: t('guide') },
    { id: 'reviews', label: feedback('title') },
    { id: 'questions', label: feedback('questions.title') },
  ].filter((entry): entry is { id: string; label: string } => !!entry);
  const listing = '/products?type=raw';
  const category = item.category_path.at(-1);
  const breadcrumb = [
    { href: '/', label: detail('home') }, { href: '/products', label: detail('products') }, { href: listing, label: t('rawProducts') },
    ...item.category_path.map(entry => ({ href: `${listing}&category=${encodeURIComponent(entry.slug)}`, label: entry.name })),
  ];
  const benefits = content.raw_benefits ?? content.benefits;
  const picked = variant ? `${item.slug}:${variant.id}` : item.slug;
  const designs = item.designs.length > 0 && <ProductsHubRow<Product> id="row-designs" cacheKey={`raw-${item.id}-designs-${locale}-${picked}`}
    title={t('designs')} href={`/products?type=design&model=${encodeURIComponent(item.slug)}${variant ? `&variant=${variant.id}` : ''}`}
    initial={item.designs} load={async () => item.designs} errorMessage={detail('rowError')}
    render={design => <ProductCard product={design} heading="h3" oneLine
      designQuery={'?' + new URLSearchParams({ products: picked, from: item.slug })} />} />;
  const row = (name: 'samples' | 'similar', title: string, items: Product[], href?: string) => items.length > 0 &&
    <ProductsHubRow<Product> id={`row-${name}`} cacheKey={`raw-${item.id}-${name}-${locale}`} title={title} href={href}
      initial={items} load={async () => items} errorMessage={detail('rowError')}
      render={product => <ProductCard product={product} heading="h3" oneLine />} />;

  return <Box sx={{ bgcolor: 'var(--paper-0)', py: { xs: 3, md: 5 }, pb: { xs: 12, md: 5 } }}><Section>
    <Breadcrumbs aria-label={detail('breadcrumb')} sx={{ mb: 2, '& ol': { flexWrap: 'nowrap', overflowX: 'auto' }, '& li': { whiteSpace: 'nowrap' } }}>
      {breadcrumb.map(entry => <Link key={entry.href} href={entry.href} prefetch={false}>{entry.label}</Link>)}
      <Typography>{item.name}</Typography>
    </Breadcrumbs>
    {offline && <Alert severity="warning" sx={{ mb: 2 }}>{detail('offline')}</Alert>}
    <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)', lg: 'minmax(0,5fr) minmax(0,4fr) minmax(280px,3fr)' } }}>
      <Box sx={{ gridRow: { md: 'span 2', lg: 'auto' }, minWidth: 0 }}>
        <ProductGallery images={images} name={item.name} position={position} onPosition={setPosition} frame={frame}
          caption={!own.length && color && item.gallery.some(image => image.color) ? detail('imageOfColor', { name: item.name, color: color.label }) : undefined}
          actions={<>
            <ProductFavoriteButton type="raw" product={{ id: item.id, name: item.name }} sx={{ border: '1px solid var(--line)' }} />
            <Tooltip title={detail('share')}>
              <IconButton aria-label={detail('share')} onClick={share} sx={{ border: '1px solid var(--line)' }}><ShareOutlined fontSize="small" /></IconButton>
            </Tooltip>
          </>} />
      </Box>

      <Stack spacing={2.5} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Chip label={t('label')} size="small" sx={{ alignSelf: 'flex-start', fontWeight: 700 }} />
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' } }}>{item.name}</Typography>
        {variant && <VariantOptions variants={variants} current={variant} colors={colors} sizes={sizes} models={models} choose={choose}
          sizeGuide={!!item.size_guide} onSizeGuide={() => setGuide(true)} />}

        {current && <Stack spacing={1} alignItems="flex-start">
          <Typography variant="subtitle2">{t('printAreas')}</Typography>
          {item.areas.length === 1
            ? <Typography variant="body2">{t('oneArea', { name: current.name, size: sizeText(current) })}</Typography>
            : <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t('printAreas')}>
              {item.areas.map((entry, index) => <ToggleButton key={entry.name} value={index} size="small" selected={showArea && index === area}
                onClick={() => chooseArea(index)} sx={{ gap: 1, textTransform: 'none', minHeight: 44 }}>
                <CheckroomOutlined fontSize="small" />
                <span><Box component="span" sx={{ display: 'block', fontWeight: 700 }}>{entry.name}</Box>{sizeText(entry)}</span>
              </ToggleButton>)}
            </Stack>}
          {item.areas.some(entry => entry.frame) && <Button size="small" variant="text" startIcon={<CropFreeOutlined />} aria-pressed={showArea}
            onClick={() => { if (!showArea) showSide(area); setShowArea(value => !value); }}>{t(showArea ? 'hideArea' : 'showArea')}</Button>}
        </Stack>}

        {item.specifications.length > 0 && <Stack spacing={0.5} alignItems="flex-start">
          {item.specifications.slice(0, 4).map(entry => <Typography key={entry.name} variant="body2"><Box component="span" color="text.secondary">{entry.name}: </Box>{entry.value}</Typography>)}
          <Button size="small" variant="text" href="#specifications">{detail('allSpecifications')}</Button>
        </Stack>}
      </Stack>

      <Paper component="aside" aria-label={t('start')} sx={{ ...panel, p: 2.5, minWidth: 0, gridColumn: { md: 2, lg: 'auto' }, position: { lg: 'sticky' }, top: { lg: 96 } }}>
        <Stack spacing={1.5}>
          {combination && <Typography variant="body2">{detail('selection')}: <strong>{combination}</strong></Typography>}
          {soldOut ? <>
            <Typography variant="h5" component="p" fontWeight={800}>{detail('unavailable')}</Typography>
            {variant && <RestockButton variantId={variant.id} productId={null} size="large" />}
          </> : <>
            <Box>
              <Typography variant="caption" color="text.secondary">{t('unitPrice')}</Typography>
              <Typography variant="h5" component="p" fontWeight={800}>{price(variant.price)}</Typography>
            </Box>
            {!variant.ready && <Alert severity="info">{pricing('incomplete')}</Alert>}
            {variant.stock <= 5 && <Typography color="error.main" fontWeight={700}>{detail('lowStock', { count: variant.stock })}</Typography>}
            {variant.ready && <TextField type="number" size="small" label={pricing('quantity')} value={count} error={count > variant.stock || count < 1}
              onChange={event => setCount(Number(event.target.value))} slotProps={{ htmlInput: { min: 1, max: variant.stock, step: 1 } }} />}
            {line && <PriceBreakdown line={line} label={detail('priceDetails')} />}
            {quoteFailed && <Alert severity="error" action={<Button onClick={() => setQuoteRetry(value => value + 1)}>{detail('retry')}</Button>}>{pricing('error')}</Alert>}
          </>}
          {item.preparation_days !== null && <Typography variant="body2">{detail('ready', { days: item.preparation_days })}</Typography>}
          {content.shipping.length > 0 && <Box>
            <Typography variant="body2">{detail('shipping')}: {joinList(content.shipping, locale)}</Typography>
            <Typography variant="caption" color="text.secondary">{detail('shippingNote')}</Typography>
          </Box>}
          {!soldOut && <>
            <Typography variant="body2">{t('priceNote')}</Typography>
            <Box sx={{ display: { xs: 'none', md: 'block' } }}>{ways}</Box>
          </>}
        </Stack>
      </Paper>
    </Box>

    <Stack component="nav" aria-label={detail('sections')} direction="row" gap={1}
      sx={{ position: 'sticky', top: 72, zIndex: 3, mt: 4, py: 1, overflowX: 'auto', bgcolor: 'var(--paper-0)', borderBottom: '1px solid var(--line)' }}>
      <SectionLinks sections={sections} />
    </Stack>

    <Stack spacing={4} sx={{ mt: 4, minWidth: 0 }}>
      {benefits.length > 0 && <Box component="ul" aria-label={detail('benefits')} sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(auto-fit,minmax(200px,1fr))' } }}>
        {benefits.map(text => <Paper component="li" key={text} variant="outlined" sx={{ p: 2, textAlign: 'center', fontWeight: 700 }}>{text}</Paper>)}
      </Box>}
      {designs}
      {row('samples', t('samples'), item.samples)}
      {item.description && <Box component="section" id="introduction" sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{detail('introduction')}</Typography>
        <Expandable more={detail('more')} less={detail('less')}><Typography sx={prose}>{item.description}</Typography></Expandable>
      </Box>}
      {item.specifications.length > 0 && <Box component="section" id="specifications" sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{detail('specifications')}</Typography>
        <Paper sx={{ ...panel, overflow: 'hidden' }}><Table><TableBody>
          {item.specifications.map(entry => <TableRow key={entry.name}>
            <TableCell component="th" scope="row" sx={{ width: '35%', color: 'text.secondary' }}>{entry.name}</TableCell>
            <TableCell sx={{ overflowWrap: 'anywhere' }}>{entry.value}</TableCell>
          </TableRow>)}
        </TableBody></Table></Paper>
      </Box>}
      <Box component="section" id="print-guide" sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{t('guide')}</Typography>
        <PrintGuide item={item} siteText={content.print_guide} />
      </Box>
      <ProductFeedback key={item.id} type="raw" id={item.id} name={item.name} />
      {row('similar', t('similar'), item.similar, category ? `${listing}&category=${encodeURIComponent(category.slug)}` : listing)}
    </Stack>

    {/* Keeps the end of the footer clear of the fixed bar. */}
    <GlobalStyles styles={{ '@media (max-width: 899.95px)': { body: { paddingBottom: 72 } } }} />
    <Paper square elevation={8} sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 0, bottom: 'calc(61px + env(safe-area-inset-bottom))', zIndex: 1050, px: 2, py: 1, gap: 2, alignItems: 'center', justifyContent: 'space-between', bgcolor: 'var(--paper-0)' }}>
      {soldOut ? <>
        <Typography fontWeight={800}>{detail('unavailable')}</Typography>
        {variant && <RestockButton variantId={variant.id} productId={null} />}
      </> : <>
        <Typography fontWeight={800}>{price(variant.price)}</Typography>
        <Button variant="contained" onClick={() => setPaths(true)}>{t('start')}</Button>
      </>}
    </Paper>
    <Drawer anchor="bottom" open={paths} onClose={() => setPaths(false)} sx={{ zIndex: theme => theme.zIndex.modal }}>
      <Stack spacing={2} sx={{ p: 2.5 }}>
        <Typography component="h2" variant="h6" fontWeight={800}>{t('start')}</Typography>
        {ways}
      </Stack>
    </Drawer>
    {variant && <ReadyFilePanel open={upload} onClose={() => setUpload(false)} item={item} variant={variant} area={area}
      onArea={chooseArea} siteGuide={content.print_guide} />}

    {variant && <PackDialog open={packing} onClose={() => setPacking(false)} variant={variant.id} stock={variant.stock}
      name={item.name} combination={combination} />}

    <SizeGuide open={guide} guide={item.size_guide} onClose={() => setGuide(false)} />
    <Snackbar open={!!shared} autoHideDuration={3000} message={shared} onClose={() => setShared(undefined)} />
  </Section></Box>;
}
