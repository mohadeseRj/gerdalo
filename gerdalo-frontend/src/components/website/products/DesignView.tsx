'use client';

import styles from './ProductDetail.module.css';
import designStyles from './DesignView.module.css';
import { designGrid, detailPadding } from './productDetailLayout';
import ArrowBack from '@mui/icons-material/ArrowBack';
import ArrowForward from '@mui/icons-material/ArrowForward';
import CheckCircle from '@mui/icons-material/CheckCircle';
import Close from '@mui/icons-material/Close';
import ContrastOutlined from '@mui/icons-material/ContrastOutlined';
import RadioButtonUnchecked from '@mui/icons-material/RadioButtonUnchecked';
import ShareOutlined from '@mui/icons-material/ShareOutlined';
import {
  Alert, Avatar, Box, Breadcrumbs, Button, ButtonBase, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  IconButton, Paper, Snackbar, Stack, Tooltip, Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { editorPath, formatChoices, parseChoices, toggleChoice, type Choice } from '@/lib/design-selection';
import { formatProductPrice, productImageUrl, swatchColor } from '@/lib/product-format';
import type { DesignModel, DesignPage } from '@/services/designService';
import { prices, type QuoteLine } from '@/services/priceService';
import type { Product } from '@/services/productService';
import PriceBreakdown from './PriceBreakdown';
import ProductCard from './ProductCard';
import ProductFavoriteButton from './ProductFavoriteButton';
import ProductGallery from './ProductGallery';
import ProductsHubRow from './ProductsHubRow';
import { Expandable, prose } from './productParts';
import TaxonomyLinks from './TaxonomyLinks';

const FIRST = 6;
const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
const source = (url: string | null) => productImageUrl(url, api) ?? undefined;

/** The raw product with a small copy of the art, shown until a full preview exists. */
function Preview({ model, art }: { model: DesignModel; art: string }) {
  return <Box sx={{ position: 'relative', width: '100%', aspectRatio: '1', bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
    <Box component="img" src={source(model.preview ?? model.photo)} alt="" loading="lazy" style={{ width: '100%', height: '100%' }} sx={{ objectFit: 'contain' }} />
    {!model.preview && <Box component="img" src={source(art)} alt="" sx={{ position: 'absolute', bottom: 4, insetInlineStart: 4, width: '35%' }} />}
  </Box>;
}

export default function DesignView({ design, choices, from }: { design: DesignPage; choices?: string; from?: string }) {
  const t = useTranslations('common.designPage');
  const detail = useTranslations('common.productDetail');
  const list = useTranslations('common.products');
  const locale = useLocale();
  const models = design.available ? design.models : [];
  const sellable = models.filter(model => model.available);
  const [selected, setSelected] = useState<Choice[]>(() => parseChoices(choices).filter(choice => sellable.some(model => model.slug === choice.slug)));
  const [position, setPosition] = useState(() => {
    const first = models.findIndex(model => model.slug === parseChoices(choices)[0]?.slug);
    return first < 0 ? 0 : first + 1;
  });
  const [hover, setHover] = useState<string>();
  const [category, setCategory] = useState('');
  const [all, setAll] = useState(false);
  const [dark, setDark] = useState(false);
  const [info, setInfo] = useState<DesignModel>();
  const [message, setMessage] = useState<string>();
  const [lines, setLines] = useState<QuoteLine[]>();
  const [total, setTotal] = useState<number>();

  const price = (value: number) => `${formatProductPrice(value, locale)} ${list('toman')}`;
  const chosen = selected.flatMap(choice => {
    const model = sellable.find(entry => entry.slug === choice.slug);
    return model ? [{ ...model, variant_id: choice.variant ?? model.variant_id! }] : [];
  });
  const estimate = total ?? chosen.reduce((sum, model) => sum + (model.price ?? 0), 0);
  const quoteKey = chosen.map(model => `${model.variant_id}:${model.version}`).join();

  useEffect(() => {
    setLines(undefined);
    setTotal(undefined);
    if (!quoteKey) return;
    const controller = new AbortController();
    prices.quote(quoteKey.split(',').map(part => {
      const [variant, version] = part.split(':').map(Number);
      return { variant_id: variant, quantity: 1, areas: [0], design_ids: [version] };
    }), controller.signal).then(result => { setLines(result.lines); setTotal(result.total); })
      .catch(() => { if (!controller.signal.aborted) setMessage(t('priceError')); });
    return () => controller.abort();
  }, [quoteKey, t]);

  function toggle(model: DesignModel) {
    const next = toggleChoice(selected, { slug: model.slug, variant: model.picked ? model.variant_id ?? undefined : undefined });
    if (!next) { setMessage(t('limit')); return; }
    setSelected(next);
    setPosition(models.indexOf(model) + 1);
    // The address carries the choices, so reloading or sharing restores them.
    const url = new URL(window.location.href);
    if (next.length) url.searchParams.set('products', formatChoices(next));
    else url.searchParams.delete('products');
    window.history.replaceState(window.history.state, '', url);
  }

  async function share() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia('(pointer: coarse)').matches) await navigator.share({ title: design.name, url });
      else { await navigator.clipboard.writeText(url); setMessage(detail('copied')); }
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setMessage(detail('copyFailed'));
    }
  }

  const ready = design.ready.length > 0 && <Box component="section" id="ready" sx={{ scrollMarginTop: 90 }}>
    <Typography variant="body2" color="var(--directory-muted)">{t('readyHint')}</Typography>
    <Typography component="h2" variant="h5" fontWeight={800} sx={{ mb: 2 }}>{t('ready')}</Typography>
    <Box className={designStyles.ready}>
      {design.ready.map(product => <ProductCard key={product.id} product={product} heading="h3" oneLine catalog />)}
    </Box>
  </Box>;

  const row = (id: string, title: string, items: Product[]) => items.length > 0 &&
    <Box>
      <ProductsHubRow<Product> id={`row-${id}`} cacheKey={`design-${design.id}-${id}-${locale}-${from ?? ''}`} title={title}
        initial={items} load={async () => items} errorMessage={detail('rowError')}
        render={product => <ProductCard product={product} heading="h3" oneLine
          designQuery={from && choices ? '?' + new URLSearchParams({ products: choices, from }) : undefined} />} />
    </Box>;

  const heart = <ProductFavoriteButton type="design" product={{ id: design.id, name: design.name }} />;
  const breadcrumb = <Breadcrumbs aria-label={detail('breadcrumb')} sx={{ mb: 2, '& a': { fontWeight: 700 }, '& ol': { flexWrap: 'nowrap', overflowX: 'auto' }, '& li': { whiteSpace: 'nowrap' } }}>
    <Link href="/">{detail('home')}</Link>
    <Link href="/products">{detail('products')}</Link>
    <Link href="/products?type=design">{t('designs')}</Link>
    <Typography dir="auto" variant="body2">{design.name}</Typography>
  </Breadcrumbs>;

  if (!design.available) {
    return <Box className={styles.page}><Section>
      {breadcrumb}
      <Typography component="h1" variant="h4" fontWeight={800} sx={{ mb: 2 }}>{design.name}</Typography>
      <Alert severity="info" sx={{ mb: 3 }}>{t('closed')}</Alert>
      {ready}
    </Section></Box>;
  }

  const shownIndex = hover ? models.findIndex(model => model.slug === hover) + 1 : position;
  const categories = [...new Map(models.flatMap(model => model.category ? [[model.category.slug, model.category.name] as const] : []))];
  const filtered = models.filter(model => !category || model.category?.slug === category);
  const visible = all ? filtered : filtered.slice(0, FIRST);
  const images = [
    { url: design.image, alt: design.name },
    ...models.map(model => ({ url: model.preview ?? model.photo ?? design.image, alt: t('previewAlt', { design: design.name, model: model.name }) })),
  ];
  const startText = chosen.length > 1 ? t('startMany', { count: chosen.length }) : t('start');
  const action = chosen.length
    ? <Button fullWidth className={styles.buy} variant="contained" size="large" component={Link} prefetch={false}
      href={editorPath(design.slug, chosen.map(model => ({ slug: model.slug, variant: model.variant_id })))}>{startText}</Button>
    : <Button fullWidth className={styles.buy} variant="contained" size="large" href="#models">{t('choose')}</Button>;
  const designer = design.designer;
  const profile = designer && '/designers/' + encodeURIComponent(designer.slug);
  const credit = (size: number, introduction = false) => designer && profile && <Stack direction="row" alignItems={introduction ? 'flex-start' : 'center'} gap={1.5}>
    <Link href={profile} aria-hidden="true" tabIndex={-1}>
      <Avatar src={source(designer.avatar)} alt="" sx={{ width: size, height: size }} />
    </Link>
    <Box sx={{ minWidth: 0 }}>
      <Link href={profile}><Typography component="span" fontWeight={700}><bdi>{designer.name}</bdi></Typography></Link>
      {introduction && <>
        {designer.description && <Typography variant="body2" sx={{ mt: 0.5, lineHeight: 1.9 }}>{designer.description}</Typography>}
        {design.supports_designer && <Typography fontWeight={700} sx={{ mt: 0.5 }}>{t('support')}</Typography>}
      </>}
    </Box>
  </Stack>;

  return <Box className={styles.page}><Section>
    {breadcrumb}
    {design.removed.length > 0 && <Alert severity="warning" sx={{ mb: 2 }}>{t('removed')}</Alert>}
    <Box sx={{ ...designGrid, ...(!sellable.length && { gridTemplateColumns: {
      xs: 'minmax(0,1fr)', sm: 'repeat(2,minmax(0,1fr))',
    } }) }}>
      <Box className={designStyles.gallery}>
        <ProductGallery floating thumbnails images={images} name={design.name} position={shownIndex} onPosition={setPosition}
          surface={dark ? 'common.black' : 'var(--paper-100)'} actions={<>
            <Tooltip title={t(dark ? 'lightGround' : 'darkGround')}>
              <IconButton aria-label={t(dark ? 'lightGround' : 'darkGround')} aria-pressed={dark} onClick={() => { setDark(!dark); setPosition(0); }}><ContrastOutlined fontSize="small" /></IconButton>
            </Tooltip>
            {heart}
            <Tooltip title={detail('share')}>
              <IconButton aria-label={detail('share')} onClick={share}><ShareOutlined fontSize="small" /></IconButton>
            </Tooltip>
          </>} />
      </Box>

      <Stack component="section" className={styles.card} spacing={1.25} sx={{ p: detailPadding }}>
        <Typography component="h1" variant="h4" sx={{ fontWeight: 800, fontSize: { xs: '1.5rem', md: '1.75rem' } }}><bdi>{design.name}</bdi></Typography>
        {credit(44)}
        {!chosen.length && sellable.length > 0 && <Typography variant="body2">
          {design.supports_designer && design.start_price !== null && <>{t('designFrom', { price: price(design.start_price) })} · </>}
          {t('modelCount', { count: sellable.length })}
        </Typography>}
        <Stack direction="row" gap={1} flexWrap="wrap" className={designStyles.tags}>
          {design.topics.style && <Chip label={design.topics.style.name} component={Link} clickable href={`/products?type=design&style=${design.topics.style.id}`} />}
          {design.topics.topic && <Chip label={design.topics.topic.name} component={Link} clickable href={`/products?type=design&topic=${design.topics.topic.id}`} />}
          {design.tags.map(tag => design.designer
            ? <Chip key={tag} label={tag} component={Link} clickable
              href={`/designers/${encodeURIComponent(design.designer.slug)}?tag=${encodeURIComponent(tag)}`} />
            : <Chip key={tag} label={tag} />)}
        </Stack>

        {!sellable.length ? <Alert severity="info">{t('noModels')}</Alert> : <Box component="section" id="models" aria-labelledby="models-title" sx={{ scrollMarginTop: 90, borderTop: '1px solid var(--directory-line)', pt: 1.5 }}>
          <Typography id="models-title" component="h2" variant="h6" fontWeight={800} sx={{ mb: 1 }}>{t('printOn')}</Typography>
          {categories.length > 1 && <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mb: 1.5 }} role="group" aria-label={t('categories')}>
            {[['', t('all')] as const, ...categories].map(([key, name]) =>
              <Chip key={key} label={name} color={category === key ? 'primary' : 'default'} aria-pressed={category === key} onClick={() => setCategory(key)} />)}
          </Stack>}
          <Box className={designStyles.models}>
            {visible.map(model => {
              const on = selected.some(choice => choice.slug === model.slug);
              return <Paper key={model.slug} variant="outlined" className={designStyles.model}
                data-selected={on} sx={{ opacity: model.available ? 1 : 0.55 }}
                onPointerEnter={event => { if (event.pointerType === 'mouse') setHover(model.slug); }} onPointerLeave={() => setHover(undefined)}>
                <ButtonBase disabled={!model.available} aria-pressed={on} aria-label={model.name} onClick={() => toggle(model)}
                  className={designStyles.select}>
                  <Typography variant="body1" fontWeight={800}><bdi>{model.name}</bdi></Typography>
                  <Typography variant="body2">{!model.available ? detail('unavailable') : model.price !== null && price(model.price)}</Typography>
                  <Box className={designStyles.preview}>
                    <Preview model={model} art={design.image} />
                    <Box className={designStyles.radio}>
                      {on ? <CheckCircle /> : <RadioButtonUnchecked />}
                    </Box>
                  </Box>
                </ButtonBase>
                <Button className={designStyles.details} size="small" variant="text" onClick={() => setInfo(model)}>{t('details')}</Button>
              </Paper>;
            })}
          </Box>
          {!all && filtered.length > FIRST && <Button variant="text" onClick={() => setAll(true)}>{t('allProducts')}</Button>}
        </Box>}
      </Stack>

      {sellable.length > 0 && <Paper component="aside" className={styles.card} aria-label={t('build')}
        sx={{ p: detailPadding, gridColumn: { sm: '1 / -1', lg: 'auto' } }}>
        <Stack spacing={1.5}>
          {!chosen.length ? design.start_price !== null && <>
            <Typography variant="body2" color="var(--directory-muted)">{t('startPrice')}</Typography>
            <Typography variant="h5" component="p" fontWeight={800} sx={{ fontSize: '1.375rem' }}>{t('from', { price: price(Math.min(...sellable.map(model => model.price ?? 0))) })}</Typography>
          </> : <>
            {chosen.map((model, index) => <Box key={model.slug}>
              <Stack direction="row" alignItems="center" gap={1}>
                <Box sx={{ width: 48, flexShrink: 0 }}><Preview model={model} art={design.image} /></Box>
                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Typography variant="body2" fontWeight={700}>{model.name}</Typography>
                  <Typography variant="caption">{price(lines?.[index]?.total ?? model.price ?? 0)}</Typography>
                </Box>
                <IconButton aria-label={t('removeModel', { name: model.name })} onClick={() => toggle(model)}><Close fontSize="small" /></IconButton>
              </Stack>
              {lines?.[index] && <PriceBreakdown line={lines[index]} label={detail('priceDetails')} />}
            </Box>)}
            <Typography variant="h6" component="p" fontWeight={800} role="status">{t('total', { price: price(estimate) })}</Typography>
            <Typography variant="caption" color="text.secondary">
              {chosen.some(model => !selected.find(choice => choice.slug === model.slug)?.variant) && `${t('estimated')} · `}{t('noShipping')}
            </Typography>
          </>}
          <Box sx={{ pt: 1 }}>{action}</Box>
          {design.ready.length > 0 && <Button variant="outlined" size="large" className={styles.outline} href="#ready">{t('wantReady')}</Button>}
          <Typography variant="body2" color="var(--directory-muted)" sx={{ lineHeight: 1.85 }}>{t('rights')}</Typography>
        </Stack>
      </Paper>}
    </Box>

    <Stack spacing={3} sx={{ mt: 3, minWidth: 0 }}>
      {ready}
      {(design.description || design.collections.length > 0) && <Box component="section" sx={{ borderTop: '1px solid var(--directory-line)', pt: 1 }}>
        <Typography component="h2" variant="h5" fontWeight={800} sx={{ mb: 0.5 }}>{t('about')}</Typography>
        {design.description && <Expandable more={detail('more')} less={detail('less')}><Typography sx={prose}>{design.description}</Typography></Expandable>}
        <TaxonomyLinks collections={design.collections} designer />
      </Box>}
      {designer && profile && <Paper component="section" className={styles.card} sx={{ px: detailPadding, py: 1.5 }}>
        <Typography component="h2" variant="h5" fontWeight={800} sx={{ mb: 1 }}>{t('designer')}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ xs: 'stretch', sm: 'center' }} gap={2}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            {credit(60, true)}
          </Box>
          <Button component={Link} href={profile} variant="outlined" className={styles.outline}
            endIcon={locale === 'fa' ? <ArrowBack /> : <ArrowForward />}>{t('profile')}</Button>
        </Stack>
      </Paper>}
      {row('designer', t('sameDesigner'), design.same_designer)}
      {row('similar', t('similar'), design.similar)}
    </Stack>

    {sellable.length > 0 && <>
      <Paper square elevation={8} className={styles.mobileBar} sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 0, bottom: 'calc(61px + env(safe-area-inset-bottom))', zIndex: 1050, px: 2, py: 1, gap: 2, alignItems: 'center', justifyContent: 'space-between', bgcolor: 'var(--directory-paper)' }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography variant="caption">{t('selectedCount', { count: chosen.length })}</Typography>
          {chosen.length > 0 && <Typography fontWeight={800}>{price(estimate)}</Typography>}
        </Box>
        <Box sx={{ flexShrink: 0, maxWidth: '60%' }}>{action}</Box>
      </Paper>
    </>}

    <Dialog open={!!info} onClose={() => setInfo(undefined)} fullWidth maxWidth="xs">
      <DialogTitle>{info?.name}</DialogTitle>
      {info && <DialogContent>
        {info.specifications.map(entry => <Typography key={entry.name} variant="body2"><Box component="span" color="text.secondary">{entry.name}: </Box>{entry.value}</Typography>)}
        {info.colors.length > 0 && <Stack direction="row" gap={1} flexWrap="wrap" sx={{ mt: 1.5 }}>
          {info.colors.map(color => <Chip key={color.label} variant="outlined" label={color.label}
            icon={<Box component="span" sx={{ width: 14, height: 14, borderRadius: '50%', border: '1px solid var(--ink-400)', bgcolor: swatchColor(color.label, color.swatch) }} />} />)}
        </Stack>}
        {info.sizes.length > 0 && <Typography variant="body2" sx={{ mt: 1.5 }}>{detail('size')}: {info.sizes.join(locale === 'fa' ? '، ' : ', ')}</Typography>}
      </DialogContent>}
      <DialogActions>
        {info && <Button component={Link} href={'/products/' + encodeURIComponent(info.slug)}>{t('viewModel')}</Button>}
        <Button onClick={() => setInfo(undefined)}>{detail('close')}</Button>
      </DialogActions>
    </Dialog>
    <Snackbar open={!!message} autoHideDuration={3000} message={message} onClose={() => setMessage(undefined)} />
  </Section></Box>;
}
