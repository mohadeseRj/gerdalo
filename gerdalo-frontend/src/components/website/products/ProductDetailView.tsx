"use client";

import styles from './ProductDetail.module.css';
import { detailGrid, detailPadding } from './productDetailLayout';
import { joinList } from '@/lib/joinList';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import {
  Alert, Box, Breadcrumbs, Button, Chip, IconButton, Paper, Skeleton, Snackbar, Stack,
  Table, TableBody, TableCell, TableRow, Tooltip, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Section from '@/components/website/ds/Section';
import TaxonomyLinks from '@/components/website/products/TaxonomyLinks';
import ProductFeedback from '@/components/website/reviews/ProductFeedback';
import { Link } from '@/i18n/routing';
import { formatProductPrice } from '@/lib/product-format';
import { changeChoice, initialVariant, type Selection } from '@/lib/variant-choice';
import ProductCartControl, { useCartLine } from '@/components/website/cart/ProductCartControl';
import { prices, type QuoteLine } from '@/services/priceService';
import type { ProductDetail, ProductExtras, ProductPageContent } from '@/services/productService';
import PriceBreakdown from './PriceBreakdown';
import ProductFavoriteButton from './ProductFavoriteButton';
import ProductGallery from './ProductGallery';
import { ProductRow, RowsFeedback, useProductRows } from './ProductRows';
import RestockButton from './RestockButton';
import { Expandable, SectionLinks, SizeGuide, VariantOptions, panel, prose } from './productParts';

export default function ProductDetailView({ product, extras, content, choice }: {
  product: ProductDetail; extras: ProductExtras; content: ProductPageContent;
  choice: { color?: string; size?: string; model?: string };
}) {
  const t = useTranslations('common.productDetail');
  const list = useTranslations('common.products');
  const feedback = useTranslations('common.reviews');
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
  const combination = joinList([color?.label, size?.label, variant?.model].filter(Boolean), locale);
  // A buyer who holds the last pieces keeps their quantity control instead of "sold out".
  const inCart = useCartLine(product.id, variant?.id);
  const soldOut = !inCart && (!variant || !variant.is_active || variant.stock <= 0);
  const nothingLeft = variants.every(item => !item.is_active || item.stock <= 0);
  const rows = useProductRows(product.id, nothingLeft);
  const price = (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;
  const title = product.title || product.name;
  // Studio products use "design · model" as the catalog title.
  const prefix = extras.design_name && extras.design_name + ' · ';
  const productName = prefix && title.startsWith(prefix) ? title.slice(prefix.length).trim() || title : title;
  const remix = product.customization
    ? '/designs/' + encodeURIComponent(product.customization.design) + '#models' : undefined;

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

  const amounts = variant && <Stack spacing={0.5} sx={{ py: 0.75 }} alignItems="flex-start">
    {variant.discount_amount > 0 && <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Typography component="del" color="text.secondary" aria-label={`${list('original')}: ${price(variant.original_price)}`}>{price(variant.original_price)}</Typography>
      <Chip size="small" label={list('discountLabel', { percent: formatProductPrice(variant.discount_percent, locale) })}
        sx={{ bgcolor: 'var(--yellow-500)', color: 'common.black', fontWeight: 700 }} />
    </Stack>}
    <Typography variant="h5" component="p" fontWeight={800} sx={{ fontSize: "1.25rem" }}>{price(variant.unit_price)}</Typography>
    {!!line?.saving_percent && <Typography variant="body2">{pricing('saving', { percent: line.saving_percent })}</Typography>}
  </Stack>;

  const sections = [
    extras.intro.length > 0 && { id: 'introduction', label: t('introduction') },
    extras.specifications.length > 0 && { id: 'specifications', label: t('specifications') },
    { id: 'reviews', label: feedback('title') },
    { id: 'questions', label: feedback('questions.title') },
  ].filter((item): item is { id: string; label: string } => !!item);
  const breadcrumb = [
    { href: '/', label: t('home') }, { href: '/products', label: t('products') },
    ...extras.category_path.map(item => ({ href: '/products?type=ready&category=' + encodeURIComponent(item.slug), label: item.name })),
  ];

  return <Box className={styles.page}><Section>
    <Breadcrumbs aria-label={t('breadcrumb')} sx={{ mb: 3, fontSize: 13, '& a': { color: 'var(--directory-muted)', fontWeight: 600 },
      '& a:hover': { textDecoration: 'underline' }, '& li': { minWidth: 0 } }}>
      {breadcrumb.map(item => <Link key={item.href} href={item.href} prefetch={false}>{item.label}</Link>)}
      <Typography variant="body2">{productName === title ? title : extras.design_name}</Typography>
    </Breadcrumbs>
    {offline && <Alert severity="warning" sx={{ mb: 2 }}>{t('offline')}</Alert>}
    <Box sx={detailGrid}>
      <Box sx={{ minWidth: 0 }}>
        <ProductGallery floating key={variant?.color ?? ''} images={images} name={title} caption={caption} actions={<>
          <ProductFavoriteButton product={{ id: product.id, name: title }} />
          <Tooltip title={t('share')}>
            <IconButton aria-label={t('share')} onClick={share}><ShareOutlinedIcon fontSize="small" /></IconButton>
          </Tooltip>
        </>} />
      </Box>

      <Paper className={styles.card} sx={{ p: detailPadding }}>
        <Stack spacing={1.5}>
          <Box>
            <Typography component="h1" fontWeight={800} sx={{ fontSize: '1.5rem', lineHeight: 1.4 }}>{productName}</Typography>
            {extras.design_name && extras.design_name !== productName &&
              <Typography fontWeight={600} sx={{ color: 'var(--directory-muted)', fontSize: '1.125rem' }}>
                {extras.design_name}
              </Typography>}
            {extras.designer && <Typography variant="body2" sx={{ mt: 1 }}>
              {t('designer')}: {extras.designer.slug
                ? <Link href={'/designers/' + encodeURIComponent(extras.designer.slug)} prefetch={false}
                    style={{ fontWeight: 700, textDecoration: 'underline', textDecorationColor: 'var(--directory-accent)',
                      textDecorationThickness: 2, textUnderlineOffset: 5 }}>{extras.designer.name}</Link>
                : extras.designer.name}
            </Typography>}
          </Box>
          {variant && <VariantOptions detail variants={variants} current={variant} colors={colors} sizes={sizes} models={models} choose={choose}
            sizeGuide={!!extras.size_guide} onSizeGuide={() => setGuide(true)} />}
          {variant && soldOut && size && color && variants.some(item => item.color === variant.color && item.is_purchasable) &&
            <Typography role="status">{t('soldOutInColor', { color: color.label })}</Typography>}
          {remix && <Button component={Link} href={remix} variant="outlined" fullWidth className={styles.outline}>{t('remix')}</Button>}

          {extras.specifications.length > 0 && <Stack spacing={0.5} alignItems="flex-start">
            {extras.specifications.slice(0, 4).map(row => <Typography key={row.name} variant="body2"><Box component="span" color="text.secondary">{row.name}: </Box>{row.value}</Typography>)}
            <Button size="small" variant="text" href="#specifications">{t('allSpecifications')}</Button>
          </Stack>}
          {extras.designer?.slug && extras.design_tags.length > 0 && <Stack component="ul" aria-label={t('tags')} direction="row" gap={1} flexWrap="wrap"
            sx={{ listStyle: 'none', p: 0, m: 0 }}>
            {extras.design_tags.map(tag => <li key={tag}>
              <Chip label={tag} variant="outlined" component={Link} clickable
                href={`/designers/${encodeURIComponent(extras.designer!.slug!)}?tag=${encodeURIComponent(tag)}`} />
            </li>)}
          </Stack>}
          <TaxonomyLinks collections={product.collections} tags={product.tags} />
        </Stack>
      </Paper>

      <Paper component="aside" className={styles.card} aria-label={t('cartBar')}
        sx={{ p: detailPadding, gridColumn: { sm: '1 / -1', lg: 'auto' } }}>
        <Stack spacing={1.5}>
          {combination && <Box>
            <Typography variant="caption" sx={{ color: 'var(--directory-muted)' }}>{t('selection')}</Typography>
            <Typography variant="body2" fontWeight={700} sx={{ mt: 0.5 }}>{combination}</Typography>
          </Box>}
          {soldOut || !variant ? <>
            <Typography variant="h5" component="p" fontWeight={800}>{t('unavailable')}</Typography>
            {variant && <RestockButton variantId={variant.id} productId={product.id} size="large" />}
          </> : <>
            {amounts}
            {!inCart && (!variant.is_purchasable || !variant.price_ready) && <Alert severity="info">{product.price_incomplete || !variant.price_ready ? pricing('incomplete') : t('unavailable')}</Alert>}
            {variant.is_purchasable && variant.stock <= 5 && <Typography color="error.main" fontWeight={700}>{t('lowStock', { count: variant.stock })}</Typography>}
            <ProductCartControl buttonClassName={styles.buy} key={variant.id} productId={product.id} variantId={variant.id} price={variant.unit_price}
              disabled={!variant.is_purchasable || !variant.price_ready} />
            {variant.is_purchasable && variant.price_ready && !quoteFailed &&
              <Box sx={{ pt: 1.5, borderTop: '1px solid var(--directory-line)' }}>
                {line ? <PriceBreakdown detail line={line} label={t('priceDetails')} /> : <Skeleton width="40%" />}
              </Box>}
            {quoteFailed && <Alert severity="error" action={<Button onClick={() => setQuoteRetry(value => value + 1)}>{t('retry')}</Button>}>{pricing('error')}</Alert>}
          </>}
          {extras.preparation_days !== null && <Typography variant="body2">{t('ready', { days: extras.preparation_days })}</Typography>}
          {content.shipping.length > 0 && <Box>
            <Typography variant="body2">{t('shipping')}: {joinList(content.shipping, locale)}</Typography>
            <Typography variant="caption" sx={{ color: 'var(--directory-muted)', display: 'block', mt: 0.75, lineHeight: 1.8 }}>{t('shippingNote')}</Typography>
          </Box>}
        </Stack>
      </Paper>
    </Box>

    <Box sx={{ mt: 1, minWidth: 0 }}>
      {extras.intro.length > 0 && <Box component="section" id="introduction" className={styles.section} sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 0.5 }}>{t('introduction')}</Typography>
        <Expandable more={t('more')} less={t('less')}>
          {extras.intro.map((text, index) => <Typography key={index} component="div" className="product-description" sx={{ ...prose, fontSize: 14, lineHeight: 2, "& + &": { mt: 0.5 } }} dangerouslySetInnerHTML={{ __html: text }} />)}
        </Expandable>
      </Box>}
      {extras.specifications.length > 0 && <Box component="section" id="specifications" className={styles.section} sx={{ scrollMarginTop: 140 }}>
        <Typography component="h2" variant="h5" sx={{ mb: 2 }}>{t('specifications')}</Typography>
        <Paper sx={{ ...panel, overflow: 'hidden' }}><Table><TableBody>
          {extras.specifications.map(row => <TableRow key={row.name}>
            <TableCell component="th" scope="row" sx={{ width: '35%', color: 'text.secondary' }}>{row.name}</TableCell>
            <TableCell sx={{ overflowWrap: 'anywhere' }}>{row.value}</TableCell>
          </TableRow>)}
        </TableBody></Table></Paper>
      </Box>}
      <ProductFeedback key={product.id} type="ready" id={product.id} name={title} />
    </Box>
    {sections.length > 0 && <Stack component="nav" aria-label={t('sections')} direction="row" gap={1}
      sx={{ mt: 1, flexWrap: 'wrap' }}>
      <SectionLinks sections={sections} />
    </Stack>}

    <Stack spacing={2} sx={{ minWidth: 0 }}>
      <Box ref={rows.anchor} />
      {nothingLeft && <><RowsFeedback {...rows} /><ProductRow productId={product.id} name="similar" rows={rows.rows} /></>}
      <ProductRow productId={product.id} name="same_design" rows={rows.rows} remix={remix} />
      {!nothingLeft && <><RowsFeedback {...rows} /><ProductRow productId={product.id} name="similar" rows={rows.rows} /></>}
      <ProductRow productId={product.id} name="designer" rows={rows.rows}
        href={extras.designer?.slug ? '/designers/' + encodeURIComponent(extras.designer.slug) : undefined} />
      <ProductRow productId={product.id} name="companions" rows={rows.rows} />
    </Stack>

    <Paper square elevation={8} className={styles.mobileBar} sx={{
      display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 0,
      bottom: 'calc(61px + env(safe-area-inset-bottom))', zIndex: 1050, px: 2, py: 1, gap: 1,
      alignItems: 'center', justifyContent: 'space-between', bgcolor: 'var(--directory-paper)',
    }}>
      {soldOut || !variant ? <>
        <Typography fontWeight={800}>{t('unavailable')}</Typography>
        {variant && <RestockButton variantId={variant.id} productId={product.id} />}
      </> : <>
        <Box sx={{ minWidth: 0 }}>
          {variant.discount_amount > 0 && <Typography component="del" variant="caption" color="text.secondary">{price(variant.original_price)}</Typography>}
          <Typography variant="body2" fontWeight={800}>{price(variant.unit_price)}</Typography>
        </Box>
        <ProductCartControl buttonClassName={styles.buy} key={variant.id} compact productId={product.id} variantId={variant.id} price={variant.unit_price}
          disabled={!variant.is_purchasable || !variant.price_ready} />
      </>}
    </Paper>

    <SizeGuide open={guide} guide={extras.size_guide} onClose={() => setGuide(false)} />
    <Snackbar open={!!shared} autoHideDuration={3000} message={shared} onClose={() => setShared(undefined)} />
  </Section></Box>;
}
