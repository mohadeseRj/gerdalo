"use client";

import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import {
  Alert, Box, Breadcrumbs, Button, Chip, Dialog, DialogContent, DialogTitle, GlobalStyles, IconButton, Paper, Snackbar, Stack,
  Table, TableBody, TableCell, TableRow, ToggleButton, Tooltip, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Section from '@/components/website/ds/Section';
import TaxonomyLinks from '@/components/website/products/TaxonomyLinks';
import { Link } from '@/i18n/routing';
import { formatProductPrice, productImageUrl, swatchColor } from '@/lib/product-format';
import { changeChoice, initialVariant, orderable, type Selection } from '@/lib/variant-choice';
import { prices, type QuoteLine } from '@/services/priceService';
import type { ProductDetail, ProductExtras, ProductPageContent } from '@/services/productService';
import PriceBreakdown from './PriceBreakdown';
import ProductFavoriteButton from './ProductFavoriteButton';
import ProductGallery from './ProductGallery';
import { ProductRow, RowsFeedback, useProductRows } from './ProductRows';
import RestockButton from './RestockButton';

const panel = { border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)' };
const prose = {
  whiteSpace: 'pre-wrap', '& p + p': { mt: 1.5 }, '& :is(ul, ol)': { ps: 3, my: 1 }, '& ul': { listStyleType: 'disc' },
  '& ol': { listStyleType: 'decimal' }, '& a': { textDecoration: 'underline' },
};

export default function ProductDetailView({ product, extras, content, choice }: {
  product: ProductDetail; extras: ProductExtras; content: ProductPageContent;
  choice: { color?: string; size?: string; model?: string };
}) {
  const t = useTranslations('common.productDetail');
  const list = useTranslations('common.products');
  const pricing = useTranslations('common.pricing');
  const locale = useLocale();
  // Choices are matched by their stable keys; the labels are only for display.
  const variants = product.variants.map(variant => ({
    ...variant, color: extras.variant_keys[variant.id]?.color ?? null, size: extras.variant_keys[variant.id]?.size ?? null,
  }));
  const [variantId, setVariantId] = useState(() => initialVariant(variants, choice, product.variant_id)?.id);
  const variant = variants.find(item => item.id === variantId);
  const [line, setLine] = useState<QuoteLine>();
  const [quoteFailed, setQuoteFailed] = useState(false);
  const [quoteRetry, setQuoteRetry] = useState(0);
  const [offline, setOffline] = useState(false);
  const [guide, setGuide] = useState(false);
  const [shared, setShared] = useState<string>();

  const colors = extras.color_choices.filter(color => variants.some(item => item.color === color.key));
  const sizes = extras.sizes.filter(size => variants.some(item => item.size === size.key));
  const models = [...new Set(variants.flatMap(item => (item.model ? [item.model] : [])))];
  const color = colors.find(item => item.key === variant?.color);
  const size = sizes.find(item => item.key === variant?.size);
  const combination = [color?.label, size?.label, variant?.model].filter(Boolean).join('، ');
  const soldOut = !variant || !variant.is_active || variant.stock <= 0;
  const nothingLeft = variants.every(item => !item.is_active || item.stock <= 0);
  const rows = useProductRows(product.id, nothingLeft);
  const price = (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;
  const title = product.title || product.name;
  const remix = product.customization
    ? '/editor/?model=' + encodeURIComponent(product.customization.model) + '&source=' + product.customization.source : undefined;

  const ownImages = product.images.filter(image => !!variant?.color && image.color_key === variant.color);
  const anyColored = product.images.some(image => image.color_key);
  const genericImages = product.images.filter(image => !image.color_key);
  const images = !anyColored ? product.images
    : ownImages.length ? ownImages : genericImages.length ? genericImages : product.images.slice(0, 1);
  const caption = anyColored && !ownImages.length && color ? t('imageOfColor', { name: title, color: color.label }) : undefined;

  useEffect(() => {
    setLine(undefined);
    setQuoteFailed(false);
    if (!variant?.price_ready || !variant.is_purchasable) return;
    const controller = new AbortController();
    prices.quote([{ product_id: product.id, variant_id: variant.id, quantity: 1 }], controller.signal)
      .then(result => setLine(result.lines[0]))
      .catch(() => { if (!controller.signal.aborted) setQuoteFailed(true); });
    return () => controller.abort();
  }, [product.id, variant?.id, variant?.price_ready, variant?.is_purchasable, quoteRetry]);

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine);
    update();
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => { window.removeEventListener('online', update); window.removeEventListener('offline', update); };
  }, []);

  // A shared link opens the same combination.
  function choose(field: keyof Selection, value: string) {
    if (!variant) return;
    const next = changeChoice(variants, variant, field, value);
    setVariantId(next.id);
    const url = new URL(window.location.href);
    url.searchParams.delete('variant');
    url.searchParams.delete('deal');
    for (const key of ['color', 'size', 'model'] as const) {
      if (next[key]) url.searchParams.set(key, next[key]);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(window.history.state, '', url);
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title, url });
      else { await navigator.clipboard.writeText(url); setShared(t('copied')); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShared(t('copyFailed'));
    }
  }

  const options = (field: 'size' | 'model', entries: { key: string; label: string }[], extra?: ReactNode) => <Stack spacing={1}>
    <Stack direction="row" alignItems="center" gap={1} flexWrap="wrap">
      <Typography variant="subtitle2">{t(field)}{entries.length === 1 ? `: ${entries[0].label}` : ''}</Typography>
      {extra}
    </Stack>
    {entries.length > 1 && <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t(field)}>
      {entries.map(entry => {
        const possible = !!variant && orderable(variants, variant, field, entry.key);
        return <ToggleButton key={entry.key} value={entry.key} size="small" selected={variant?.[field] === entry.key}
          onClick={() => choose(field, entry.key)} aria-label={possible ? entry.label : `${entry.label} (${t('unavailable')})`}
          sx={{ minWidth: 48, textTransform: 'none', textDecoration: possible ? 'none' : 'line-through', color: possible ? 'text.primary' : 'text.disabled' }}>
          {entry.label}
        </ToggleButton>;
      })}
    </Stack>}
  </Stack>;

  const amounts = variant && <Stack spacing={0.5} alignItems="flex-start">
    {variant.discount_amount > 0 && <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Typography component="del" color="text.secondary" aria-label={`${list('original')}: ${price(variant.original_price)}`}>{price(variant.original_price)}</Typography>
      <Chip size="small" label={list('discountLabel', { percent: formatProductPrice(variant.discount_percent, locale) })}
        sx={{ bgcolor: 'var(--yellow-500)', color: 'common.black', fontWeight: 700 }} />
    </Stack>}
    <Typography variant="h5" component="p" fontWeight={800}>{price(variant.unit_price)}</Typography>
    {!!line?.saving_percent && <Typography variant="body2">{pricing('saving', { percent: line.saving_percent })}</Typography>}
  </Stack>;

  // The cart arrives with its own step; until then the button states why it is closed.
  const cartButton = <Button variant="contained" size="large" disabled aria-describedby="cart-coming-soon">{t('addToCart')}</Button>;

  const sections = [
    extras.intro.length > 0 && { id: 'introduction', label: t('introduction') },
    extras.specifications.length > 0 && { id: 'specifications', label: t('specifications') },
  ].filter((item): item is { id: string; label: string } => !!item);
  const breadcrumb = [
    { href: '/', label: t('home') }, { href: '/products', label: t('products') },
    ...extras.category_path.map(item => ({ href: '/products?type=ready&category=' + encodeURIComponent(item.slug), label: item.name })),
  ];

  return <Box sx={{ bgcolor: 'var(--paper-0)', py: { xs: 3, md: 5 }, pb: { xs: 12, md: 5 } }}><Section>
    <Breadcrumbs aria-label={t('breadcrumb')} sx={{ mb: 2, '& ol': { flexWrap: 'nowrap', overflowX: 'auto' }, '& li': { whiteSpace: 'nowrap' } }}>
      {breadcrumb.map(item => <Link key={item.href} href={item.href} prefetch={false}>{item.label}</Link>)}
      <Typography>{title}</Typography>
    </Breadcrumbs>
    {offline && <Alert severity="warning" sx={{ mb: 2 }}>{t('offline')}</Alert>}
    <Box sx={{ display: 'grid', gap: 3, alignItems: 'start', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)', lg: 'minmax(0,5fr) minmax(0,4fr) minmax(280px,3fr)' } }}>
      <Box sx={{ gridRow: { md: 'span 2', lg: 'auto' }, minWidth: 0 }}>
        <ProductGallery key={variant?.color ?? ''} images={images} name={title} caption={caption} actions={<>
          <ProductFavoriteButton product={{ id: product.id, name: title }} sx={{ border: '1px solid var(--line)' }} />
          <Tooltip title={t('share')}>
            <IconButton aria-label={t('share')} onClick={share} sx={{ border: '1px solid var(--line)' }}><ShareOutlinedIcon fontSize="small" /></IconButton>
          </Tooltip>
        </>} />
      </Box>

      <Stack spacing={2.5} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.6rem', md: '2rem' } }}>{title}</Typography>
        {(extras.design_name || extras.designer) && <Stack direction="row" gap={2} flexWrap="wrap">
          {extras.design_name && <Typography variant="body2">{t('design')}: {extras.design_name}</Typography>}
          {extras.designer && <Typography variant="body2">{t('designer')}: {extras.designer.slug
            ? <Link href={'/designers/' + encodeURIComponent(extras.designer.slug)} prefetch={false} style={{ textDecoration: 'underline' }}>{extras.designer.name}</Link>
            : extras.designer.name}</Typography>}
        </Stack>}

        {colors.length > 0 && <Stack spacing={1}>
          <Typography variant="subtitle2">{colors.length === 1 ? `${t('color')}: ${colors[0].label}` : t('chooseColor', { name: color?.label ?? '' })}</Typography>
          {colors.length > 1 && <Stack direction="row" gap={1} flexWrap="wrap" role="group" aria-label={t('color')}>
            {colors.map(item => {
              const possible = !!variant && orderable(variants, variant, 'color', item.key);
              return <Tooltip key={item.key} title={item.label}>
                <ToggleButton value={item.key} size="small" selected={variant?.color === item.key} onClick={() => choose('color', item.key)}
                  aria-label={possible ? item.label : `${item.label} (${t('unavailable')})`} sx={{ gap: 1, textTransform: 'none', minHeight: 44, minWidth: 44, borderRadius: 'var(--radius-pill)' }}>
                  <Box component="span" aria-hidden="true" sx={{ width: 24, height: 24, borderRadius: '50%', border: '1px solid var(--ink-400)', bgcolor: swatchColor(item.label, item.swatch), position: 'relative', overflow: 'hidden',
                    ...(!possible && { '&::after': { content: '""', position: 'absolute', left: '-20%', right: '-20%', top: 'calc(50% - 1px)', borderTop: '2px solid var(--ink-900)', transform: 'rotate(-45deg)' } }) }} />
                  <Box component="span" sx={{ display: { md: 'none' }, textDecoration: possible ? 'none' : 'line-through' }}>{item.label}</Box>
                </ToggleButton>
              </Tooltip>;
            })}
          </Stack>}
        </Stack>}
        {sizes.length > 0 && options('size', sizes, extras.size_guide && <Button size="small" variant="text" onClick={() => setGuide(true)}>{t('sizeGuide')}</Button>)}
        {sizes.length === 0 && extras.size_guide && <Button variant="text" onClick={() => setGuide(true)} sx={{ alignSelf: 'flex-start' }}>{t('sizeGuide')}</Button>}
        {models.length > 0 && options('model', models.map(model => ({ key: model, label: model })))}
        {variant && soldOut && size && color && variants.some(item => item.color === variant.color && item.is_purchasable) &&
          <Typography role="status">{t('soldOutInColor', { color: color.label })}</Typography>}
        {remix && <Button component={Link} href={remix} variant="outlined" sx={{ alignSelf: 'flex-start' }}>{t('remix')}</Button>}

        {extras.specifications.length > 0 && <Stack spacing={0.5} alignItems="flex-start">
          {extras.specifications.slice(0, 4).map(row => <Typography key={row.name} variant="body2"><Box component="span" color="text.secondary">{row.name}: </Box>{row.value}</Typography>)}
          <Button size="small" variant="text" href="#specifications">{t('allSpecifications')}</Button>
        </Stack>}
        <TaxonomyLinks collections={product.collections} tags={product.tags} />
      </Stack>

      <Paper component="aside" aria-label={t('cartBar')} sx={{ ...panel, p: 2.5, minWidth: 0, gridColumn: { md: 2, lg: 'auto' }, position: { lg: 'sticky' }, top: { lg: 96 } }}>
        <Stack spacing={1.5}>
          {combination && <Typography variant="body2">{t('selection')}: <strong>{combination}</strong></Typography>}
          {soldOut ? <>
            <Typography variant="h5" component="p" fontWeight={800}>{t('unavailable')}</Typography>
            {variant && <RestockButton variantId={variant.id} productId={product.id} size="large" />}
          </> : <>
            {amounts}
            {!variant.is_purchasable && <Alert severity="info">{product.price_incomplete || !variant.price_ready ? pricing('incomplete') : t('unavailable')}</Alert>}
            {variant.is_purchasable && variant.stock <= 5 && <Typography color="error.main" fontWeight={700}>{t('lowStock', { count: variant.stock })}</Typography>}
            {cartButton}
            <Typography id="cart-coming-soon" variant="caption" color="text.secondary">{t('comingSoon')}</Typography>
            {line && <PriceBreakdown line={line} label={t('priceDetails')} />}
            {quoteFailed && <Alert severity="error" action={<Button onClick={() => setQuoteRetry(value => value + 1)}>{t('retry')}</Button>}>{pricing('error')}</Alert>}
          </>}
          {extras.preparation_days !== null && <Typography variant="body2">{t('ready', { days: extras.preparation_days })}</Typography>}
          {content.shipping.length > 0 && <Box>
            <Typography variant="body2">{t('shipping')}: {content.shipping.join('، ')}</Typography>
            <Typography variant="caption" color="text.secondary">{t('shippingNote')}</Typography>
          </Box>}
        </Stack>
      </Paper>
    </Box>

    {sections.length > 0 && <Stack component="nav" aria-label={t('sections')} direction="row" gap={1}
      sx={{ position: 'sticky', top: 72, zIndex: 3, mt: 4, py: 1, overflowX: 'auto', bgcolor: 'var(--paper-0)', borderBottom: '1px solid var(--line)' }}>
      <SectionLinks sections={sections} />
    </Stack>}

    <Stack spacing={4} sx={{ mt: 4, minWidth: 0 }}>
      {nothingLeft && <><RowsFeedback {...rows} /><ProductRow productId={product.id} name="similar" rows={rows.rows} /></>}
      {content.benefits.length > 0 && <Box component="ul" aria-label={t('benefits')} sx={{ m: 0, p: 0, listStyle: 'none', display: 'grid', gap: 1.5, gridTemplateColumns: { xs: 'minmax(0,1fr)', sm: 'repeat(auto-fit,minmax(200px,1fr))' } }}>
        {content.benefits.map(item => <Paper component="li" key={item} variant="outlined" sx={{ p: 2, textAlign: 'center', fontWeight: 700 }}>{item}</Paper>)}
      </Box>}
      <ProductRow productId={product.id} name="same_design" rows={rows.rows} remix={remix} />
      {extras.intro.length > 0 && <Box component="section" id="introduction" sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{t('introduction')}</Typography>
        <Expandable more={t('more')} less={t('less')}>
          {extras.intro.map((text, index) => <Typography key={index} component="div" className="product-description" sx={{ ...prose, mb: 2 }} dangerouslySetInnerHTML={{ __html: text }} />)}
        </Expandable>
      </Box>}
      {extras.specifications.length > 0 && <Box component="section" id="specifications" sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{t('specifications')}</Typography>
        <Paper sx={{ ...panel, overflow: 'hidden' }}><Table><TableBody>
          {extras.specifications.map(row => <TableRow key={row.name}>
            <TableCell component="th" scope="row" sx={{ width: '35%', color: 'text.secondary' }}>{row.name}</TableCell>
            <TableCell sx={{ overflowWrap: 'anywhere' }}>{row.value}</TableCell>
          </TableRow>)}
        </TableBody></Table></Paper>
      </Box>}
      <Box ref={rows.anchor} />
      {!nothingLeft && <><RowsFeedback {...rows} /><ProductRow productId={product.id} name="similar" rows={rows.rows} /></>}
      <ProductRow productId={product.id} name="designer" rows={rows.rows}
        href={extras.designer?.slug ? '/designers/' + encodeURIComponent(extras.designer.slug) : undefined} />
      <ProductRow productId={product.id} name="companions" rows={rows.rows} />
    </Stack>

    {/* Keeps the end of the footer clear of the fixed bar. */}
    <GlobalStyles styles={{ '@media (max-width: 899.95px)': { body: { paddingBottom: 72 } } }} />
    <Paper square elevation={8} sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 0, bottom: 'calc(61px + env(safe-area-inset-bottom))', zIndex: 1050, px: 2, py: 1, gap: 2, alignItems: 'center', justifyContent: 'space-between', bgcolor: 'var(--paper-0)' }}>
      {soldOut ? <>
        <Typography fontWeight={800}>{t('unavailable')}</Typography>
        {variant && <RestockButton variantId={variant.id} productId={product.id} />}
      </> : <>
        <Box sx={{ minWidth: 0 }}>
          {variant.discount_amount > 0 && <Typography component="del" variant="caption" color="text.secondary">{price(variant.original_price)}</Typography>}
          <Typography fontWeight={800}>{price(variant.unit_price)}</Typography>
        </Box>
        <Button variant="contained" disabled aria-describedby="cart-coming-soon">{t('addToCart')}</Button>
      </>}
    </Paper>

    <Dialog open={guide} onClose={() => setGuide(false)} fullWidth maxWidth="sm">
      <DialogTitle>{t('sizeGuide')}</DialogTitle>
      <DialogContent>
        {extras.size_guide?.text && <Typography sx={{ whiteSpace: 'pre-wrap', mb: 2 }}>{extras.size_guide.text}</Typography>}
        {extras.size_guide?.image && <Box component="img" alt={t('sizeGuide')} sx={{ width: '100%' }}
          src={productImageUrl(extras.size_guide.image, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api') ?? undefined} />}
        <Button onClick={() => setGuide(false)}>{t('close')}</Button>
      </DialogContent>
    </Dialog>
    <Snackbar open={!!shared} autoHideDuration={3000} message={shared} onClose={() => setShared(undefined)} />
  </Section></Box>;
}

function SectionLinks({ sections }: { sections: { id: string; label: string }[] }) {
  const [active, setActive] = useState(sections[0]?.id);
  useEffect(() => {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.find(entry => entry.isIntersecting);
      if (visible) setActive(visible.target.id);
    }, { rootMargin: '-140px 0px -60% 0px' });
    sections.forEach(section => { const element = document.getElementById(section.id); if (element) observer.observe(element); });
    return () => observer.disconnect();
  }, [sections.map(section => section.id).join()]); // eslint-disable-line react-hooks/exhaustive-deps
  return <>{sections.map(section => <Button key={section.id} href={'#' + section.id} variant={active === section.id ? 'contained' : 'text'}
    aria-current={active === section.id ? 'location' : undefined} sx={{ flexShrink: 0 }}>{section.label}</Button>)}</>;
}

function Expandable({ children, more, less }: { children: ReactNode; more: string; less: string }) {
  const [open, setOpen] = useState(false);
  const [long, setLong] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => { if (body.current) setLong(body.current.scrollHeight > 180); }, []);
  return <>
    <Box ref={body} sx={{ overflow: 'hidden', maxHeight: open ? 'none' : 160, overflowWrap: 'anywhere' }}>{children}</Box>
    {long && <Button variant="text" aria-expanded={open} onClick={() => setOpen(value => !value)}>{open ? less : more}</Button>}
  </>;
}
