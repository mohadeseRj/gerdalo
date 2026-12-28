"use client";

import { Link } from '@/i18n/routing';
import { useState } from 'react';
import { Box, Button, Card, Chip, Dialog, DialogContent, DialogTitle, IconButton, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useLocale, useTranslations } from 'next-intl';
import type { Product } from '@/services/productService';
import { formatProductPrice, productImageUrl, swatchColor } from '@/lib/product-format';
import ProductFavoriteButton from './ProductFavoriteButton';

export default function ProductCard({ product, heading = "h2", oneLine = false }: { product: Product; heading?: "h2" | "h3"; oneLine?: boolean }) {
  const t = useTranslations('common.products');
  const detail = useTranslations('common.productDetail');
  const locale = useLocale();
  const [brokenImage, setBrokenImage] = useState<string>();
  const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const [chooseModel, setChooseModel] = useState(false);
  const listing = !!product.kind;
  const pickModel = product.kind === 'design' && (product.models?.length ?? 0) > 1;
  const designPath = (model: string) => '/editor/?model=' + encodeURIComponent(model) + '&source=' + product.design_version_id;
  const select = (event: React.MouseEvent) => {
    if (pickModel) {
      event.preventDefault();
      setChooseModel(true);
    }
  };
  const href = product.kind === 'design'
    ? designPath(product.model ?? '')
    : product.kind === 'raw' ? '/raw-products/' + encodeURIComponent(product.slug) + '?variant=' + product.variant_id
    : '/products/' + encodeURIComponent(product.slug) + (listing && product.variant_id ? '?variant=' + product.variant_id : product.deal ? '?deal=1' : '');
  const unavailable = product.is_purchasable === false;
  const pricing = useTranslations('common.pricing');
  const price = (n: number) => `${formatProductPrice(n, locale)} ${t('toman')}`;

  const card = (
    <Card component="article" sx={{
      position: 'relative', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.75,
      p: 'calc(var(--radius-lg) - var(--radius-sm))', borderRadius: 'var(--radius-lg)',
      outline: '1px solid var(--line)', outlineOffset: '-1px',
      boxShadow: 'var(--shadow-card)', bgcolor: unavailable ? 'var(--neutral-bg)' : 'var(--paper-0)',
      color: 'var(--ink-900)', filter: unavailable ? 'grayscale(1)' : undefined,
    }}>
      <Box sx={{
        position: 'relative', width: '100%', bgcolor: 'var(--paper-100)',
        aspectRatio: { xs: '4 / 3', lg: '16 / 9' }, borderRadius: 'var(--radius-sm)',
        flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center',
      }}>
        {image && brokenImage !== image
          ? <Box component="img" src={image} alt={product.name} loading="lazy"
              onError={() => setBrokenImage(image)}
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />
          : <Typography color="text.secondary" variant="body2" sx={{ px: 0.5, textAlign: 'center' }}>{t('noImage')}</Typography>}
        {product.has_discount && (
          <Chip label={t('discountLabel', { percent: formatProductPrice(product.discount_percent, locale) })}
            size="small" sx={{
              position: 'absolute', insetInlineStart: 4, insetBlockStart: 4, maxWidth: 'calc(100% - 48px)',
              borderRadius: 'var(--radius-pill)', bgcolor: 'var(--yellow-500)', color: 'common.black', fontWeight: 700,
            }} />
        )}
        {listing && unavailable && <Chip label={t('unavailable')} size="small" sx={{ position: 'absolute', bottom: 4, insetInlineStart: 4 }} />}
        {(!listing || product.kind === 'ready') && <ProductFavoriteButton product={product} sx={{ position: 'absolute', zIndex: 1, insetInlineEnd: 4, insetBlockStart: 4 }} />}
      </Box>

      {!!product.colors?.length && (
        <Box component="ul" role="list" aria-label={t('availableColors')} sx={{
          m: 0, p: 0, listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 0.5,
        }}>
          {product.colors.map(({ label, swatch }) => (
            <Box component="li" key={label} aria-label={label} title={label} sx={{
              width: 14, height: 14, boxSizing: 'border-box', borderRadius: 'var(--radius-pill)',
              border: '1px solid var(--ink-400)',
              backgroundColor: swatchColor(label, swatch),
            }} />
          ))}
        </Box>
      )}

      <Typography component={heading} sx={{
        fontWeight: 700, fontSize: { xs: '0.875rem', md: '1rem' }, lineHeight: 1.4,
        overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: listing || oneLine ? 1 : 2, overflow: 'hidden',
      }}>
        {unavailable && !listing ? product.name : (
          <Link href={href} onClick={select} prefetch={false} style={{ color: 'inherit', textDecoration: 'none' }}>{product.name}</Link>
        )}
      </Typography>
      {listing && <Box component={Link} href={href} onClick={select} prefetch={false} aria-label={product.name}
        sx={{ position: 'absolute', inset: 0, '&:focus-visible': { outline: '2px solid var(--ink-900)', outlineOffset: -3 } }} />}
      {product.kind === 'design' && product.designer_name && <Typography variant="caption" sx={{ position: 'relative' }}>
        {product.designer_slug ? <Link href={'/designers/' + encodeURIComponent(product.designer_slug)}>{product.designer_name}</Link> : product.designer_name}
      </Typography>}
      {product.kind !== 'design' && product.category_name && (
        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{product.category_name}</Typography>
      )}

      <Box sx={{ mt: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
        <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {product.has_discount && product.original_price !== null && (
            <Typography component="del" variant="caption" sx={{ display: 'block', color: 'var(--ink-400)' }}
              aria-label={`${t('original')}: ${price(product.original_price)}`}>{price(product.original_price)}</Typography>
          )}
          <Typography sx={{ fontWeight: 700, fontSize: { xs: '0.875rem', md: '1rem' } }}>
            {product.final_price === null ? t('unpriced') : (product.kind === "design" ? t("from") + " " : "") + price(product.final_price)}
          </Typography>
          {product.price_incomplete && <Typography variant="caption">{pricing('incomplete')}</Typography>}
        </Box>
        <IconButton onClick={select} component={unavailable && !listing ? 'button' : Link}
          {...(unavailable && !listing ? { disabled: true } : { href, prefetch: false })}
          aria-label={t('openProduct', { name: product.name })}
          sx={{
            flexShrink: 0, width: 40, height: 40, borderRadius: 'var(--radius-pill)',
            bgcolor: 'var(--yellow-500)', color: 'common.black',
            '&.Mui-disabled': { bgcolor: 'var(--line)', color: 'var(--ink-700)' },
            '&:hover': { bgcolor: 'var(--yellow-400)' },
            '&.Mui-focusVisible': { outline: '2px solid var(--ink-900)', outlineOffset: '-3px' },
          }}>
          <AddIcon aria-hidden="true" />
        </IconButton>
      </Box>
    </Card>
  );

  if (pickModel) return <>
    {card}
    <Dialog open={chooseModel} onClose={() => setChooseModel(false)} fullWidth maxWidth="xs">
      <DialogTitle>{product.name}</DialogTitle>
      <DialogContent>
        <Typography>{t('printable_on')}</Typography>
        {product.models?.map(model => <Button key={model.slug} component={Link} href={designPath(model.slug)}
          fullWidth onClick={() => setChooseModel(false)}>{model.name}</Button>)}
      </DialogContent>
    </Dialog>
  </>;
  return unavailable && !listing ? (
    <Tooltip describeChild title={detail('unavailable')} followCursor disableFocusListener disableTouchListener
      slotProps={{ tooltip: { sx: { bgcolor: 'var(--ink-900)', color: 'var(--paper-0)', borderRadius: 'var(--radius-pill)' } } }}>
      {card}
    </Tooltip>
  ) : card;
}
