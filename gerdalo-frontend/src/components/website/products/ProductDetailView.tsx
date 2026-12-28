"use client";
import { useEffect, useRef, useState } from 'react';
import { prices, type QuoteLine } from '@/services/priceService';
import PriceBreakdown from './PriceBreakdown';
import { Box, Breadcrumbs, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import Section from '@/components/website/ds/Section';
import ProductCard from './ProductCard';
import ProductFavoriteButton from './ProductFavoriteButton';
import type { ProductDetail } from '@/services/productService';
import TaxonomyLinks from '@/components/website/products/TaxonomyLinks';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';
import { validQuantity } from '@/lib/product-quantity';
export default function ProductDetailView({ product }: { product: ProductDetail }) {
  const t = useTranslations('common.productDetail');
  const list = useTranslations('common.products');
  const studio = useTranslations('studio');
  const locale = useLocale();
  const [active, setActive] = useState(() => Math.max(0, product.images.findIndex(image => image.url === product.main_image_url)));
  const [pickedColor, setPickedColor] = useState<string | null>(product.color_key ?? null);
  const selectedVariant = product.variants.find(v => v.color_key === pickedColor && v.is_active && v.id === product.variant_id)
    ?? product.variants.find(v => v.color_key === pickedColor && v.is_active);
  const [broken, setBroken] = useState<string[]>([]);
  const [quantities, setQuantities] = useState<Record<number, string>>({});
  const [lines, setLines] = useState<QuoteLine[]>([]);
  const [error, setError] = useState(false);
  const pricing = useTranslations('common.pricing');
  useEffect(() => {
    const controller = new AbortController();
    setLines([]);
    setError(false);
    const available = product.variants.filter(v => v.price_ready && v.is_purchasable);
    const items = available.filter(v => validQuantity(quantities[v.id] ?? '0', v.stock, true) && Number(quantities[v.id]) > 0)
      .map(v => ({ product_id: product.id, variant_id: v.id, quantity: Number(quantities[v.id]) }));
    const initial = available.find(v => v.id === selectedVariant?.id) ?? available[0];
    if (!items.length && initial) items.push({ product_id: product.id, variant_id: initial.id, quantity: 1 });
    if (!items.length) return;
    const timer = setTimeout(() => {
      prices.quote(items, controller.signal).then(result => setLines(result.lines))
        .catch(() => { if (!controller.signal.aborted) setError(true); });
    }, 250);
    return () => { controller.abort(); clearTimeout(timer); };
  }, [product, quantities, selectedVariant]);
  const touch = useRef<number | null>(null);
  const images = product.images;
  const imageBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  function chooseColor(color: string) {
    const index = images.findIndex(item => item.color_key === color && !broken.includes(productImageUrl(item.url, imageBase) ?? ''));
    setPickedColor(color);
    setActive(index < 0 ? 0 : index);
  }
  const move = (delta: number) => setActive(i => images.length ? (i + delta + images.length) % images.length : 0);
  const image = images[active];
  const src = image && productImageUrl(image.url, imageBase);
  const price = (n: number) => `${formatProductPrice(n, locale)} ${list('toman')}`;
  const selected = product.variants.reduce((sum, v) => {
    const value = quantities[v.id] ?? '0';
    return sum + (validQuantity(value, v.stock, v.is_purchasable) ? Number(value) : 0);
  }, 0);
  return <Box sx={{ bgcolor: 'var(--paper-0)', py: { xs: 3, md: 5 } }}><Section>
    <Breadcrumbs aria-label={list('breadcrumb')} sx={{ mb: 3 }}><Link href="/products" prefetch={false}>{list('breadcrumbProducts')}</Link><Typography>{product.title || product.name}</Typography></Breadcrumbs>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0,1fr)', md: 'minmax(0,1fr) minmax(0,1fr)' }, gap: 4 }}>
      <Paper component="section" aria-label={t('gallery')} sx={{ p: 2, minWidth: 0, border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', boxShadow: 'var(--shadow-card)' }}>
        <Box tabIndex={0} role="group" aria-label={t('galleryKeys')} onKeyDown={e => {
          if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); move((e.key === 'ArrowRight' ? 1 : -1) * (locale === 'fa' ? -1 : 1)); }
          if (e.key === 'Home') { e.preventDefault(); setActive(0); }
          if (e.key === 'End') { e.preventDefault(); setActive(Math.max(0, images.length - 1)); }
        }} onTouchStart={e => { touch.current = e.touches[0].clientX; }} onTouchEnd={e => {
          if (touch.current !== null) { const delta = touch.current - e.changedTouches[0].clientX; if (Math.abs(delta) > 40) move((delta > 0 ? 1 : -1) * (locale === 'fa' ? -1 : 1)); } touch.current = null;
        }} sx={{
          position: 'relative', aspectRatio: '1', overflow: 'hidden', display: 'flex',
          alignItems: 'center', justifyContent: 'center',
          bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-lg)', touchAction: 'pan-y',
          '&:focus-visible': { outline: '3px solid var(--ink-900)', outlineOffset: 3 },
        }}>
          {src && !broken.includes(src) ? (
            <Box component="img" src={src} alt={image.alt || product.title || product.name}
              onError={() => {
                setBroken(b => [...b, src]);
                if (active > 0 && pickedColor) setActive(0);
              }}
              style={{ width: '100%', height: '100%' }}
              sx={{ position: 'absolute', inset: 0, display: 'block', maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }} />
          ) : <Typography>{list('noImage')}</Typography>}
        </Box>
        {images.length > 1 && <Stack direction="row" sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 2 }}><Button onClick={() => move(-1)}>{t('previous')}</Button><Typography role="status" aria-live="polite">{t('imagePosition', { current: active + 1, total: images.length })}</Typography><Button onClick={() => move(1)}>{t('next')}</Button></Stack>}
      </Paper>
      <Stack spacing={3} sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        <Stack direction="row" gap={1} alignItems="flex-start" justifyContent="space-between">
          <Typography component="h1" variant="h3" sx={{ fontSize: { xs: '2rem', md: '2.8rem' }, fontWeight: 800 }}>{product.title || product.name}</Typography>
          <ProductFavoriteButton product={product} sx={{ flexShrink: 0, border: '1px solid var(--line)' }} />
        </Stack>
        {product.category_name && <Typography>{t('category')}: {product.category_name}</Typography>}
        {!!product.color_choices?.length && <Stack spacing={0.75}>
          <Typography variant="subtitle2">{t('color')}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {product.color_choices.map(color => <ToggleButton key={color.key} value={color.key} size="small"
              selected={pickedColor === color.key} onClick={() => chooseColor(color.key)} sx={{ gap: 1, textTransform: 'none' }}>
              <Box component="span" aria-hidden="true" sx={{ width: 18, height: 18, borderRadius: '50%', bgcolor: color.swatch, border: '1px solid', borderColor: 'divider' }} />
              {color.label}
            </ToggleButton>)}
          </Stack>
        </Stack>}
        <Stack spacing={1} alignItems="flex-start">
          {selectedVariant && selectedVariant.discount_amount > 0 && <>
            <Typography component="del" aria-label={list('original')}>{price(selectedVariant.original_price)}</Typography>
            <Chip label={list('discountLabel', { percent: formatProductPrice(selectedVariant.discount_percent, locale) })} sx={{ bgcolor: 'var(--yellow-500)' }} />
            <Typography>{pricing('discount')} · {price(selectedVariant.discount_amount)}</Typography>
          </>}
          <Typography variant="h5">{selectedVariant ? price(selectedVariant.unit_price) : product.final_price === null ? list('unpriced') : price(product.final_price)}</Typography>
          {product.is_purchasable && <Typography variant="caption">{pricing('estimate')}</Typography>}
          <Chip label={product.is_purchasable ? t('available') : product.price_incomplete ? pricing('incomplete') : t('unavailable')} />
          {product.customization && <Button component={Link} href={'/editor/?model=' + encodeURIComponent(product.customization.model) + '&source=' + product.customization.source}>
            {studio('customize')}
          </Button>}
        </Stack>
        {product.description && (
          <Typography component="div" className="product-description" sx={{
            whiteSpace: 'pre-wrap',
            '& p + p': { mt: 1.5 },
            '& :is(ul, ol)': { ps: 3, my: 1 },
            '& ul': { listStyleType: 'disc' },
            '& ol': { listStyleType: 'decimal' },
            '& a': { textDecoration: 'underline' },
          }} dangerouslySetInnerHTML={{ __html: product.description }} />
        )}
      </Stack>
    </Box>
    <Typography component="h2" variant="h5" sx={{ mt: 5, mb: 2 }}>{t('variants')}</Typography>
    <TableContainer component={Paper} tabIndex={0} aria-label={t('variants')} sx={{ borderRadius: 'var(--radius-lg)', border: '1px solid var(--line)', boxShadow: 'var(--shadow-card)' }}>
      <Table sx={{ minWidth: 700 }}><caption>{t('tableHelp')}</caption><TableHead><TableRow>{['color','size','model','sku','unitPrice','stock','quantity'].map(key => <TableCell key={key} scope="col">{t(key)}</TableCell>)}</TableRow></TableHead>
        <TableBody>{product.variants.map(v => {
          const value = quantities[v.id] ?? '0';
          const invalid = !validQuantity(value, v.stock, v.is_purchasable);
          const line = lines.find(item => item.variant_id === v.id);
          const label = `${t('quantity')} ? ${[v.color,v.size,v.model,v.sku].filter(Boolean).join(' / ')}`;
          return <TableRow key={v.id}>
            <TableCell component="th" scope="row">{v.color || t('unspecified')}</TableCell><TableCell>{v.size || t('unspecified')}</TableCell><TableCell>{v.model || t('unspecified')}</TableCell><TableCell><bdi>{v.sku}</bdi></TableCell>
            <TableCell>{line ? <PriceBreakdown line={line} /> : <>
              {v.discount_amount > 0 && <Typography component="del" variant="body2">{price(v.original_price)}</Typography>}
              <Typography>{price(v.unit_price)}</Typography>
              {v.discount_amount > 0 && <Typography variant="caption">{pricing('discount')} · {price(v.discount_amount)}</Typography>}
            </>}</TableCell><TableCell>{v.is_purchasable ? t('inStock', { count: v.stock }) : t('unavailable')}</TableCell>
            <TableCell><TextField id={`quantity-${v.id}`} label={label} type="number" size="small" value={value} disabled={!v.is_purchasable} error={invalid}
              helperText={invalid ? t('quantityError', { max: v.stock }) : undefined} onChange={e => setQuantities(q => ({ ...q, [v.id]: e.target.value }))}
              slotProps={{ htmlInput: { min: 0, max: v.stock, step: 1, inputMode: 'numeric' } }} sx={{ minWidth: 170 }} /></TableCell>
          </TableRow>;
        })}</TableBody></Table>
    </TableContainer>
    {product.variants.length === 0 && <Typography sx={{ mt: 2 }}>{t('unavailable')}</Typography>}
    {error && <Typography role="alert">{pricing('error')}</Typography>}
    {selected > 0 && lines.length > 0 && <Typography>{pricing('total')} · {price(lines.reduce((sum, item) => sum + item.total, 0))}</Typography>}
    <Stack spacing={2} sx={{ mt: 3 }} alignItems="flex-start"><Typography role="status">{t('selected', { count: selected })}</Typography><Button variant="contained" disabled aria-describedby="cart-coming-soon">{t('addToCart')}</Button><Typography id="cart-coming-soon">{t('comingSoon')}</Typography></Stack>
    <TaxonomyLinks collections={product.collections} tags={product.tags} />
    {product.related.length > 0 && <Box component="section" sx={{ mt: 6 }}><Typography component="h2" variant="h5" sx={{ mb: 3 }}>{t('related')}</Typography><Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', lg: 'repeat(4,minmax(0,1fr))' }, gap: 2 }}>{product.related.map(item => <ProductCard key={item.id} product={item} />)}</Box></Box>}
  </Section></Box>;
}
