"use client";

import { Link } from '@/i18n/routing';
import { useState } from 'react';
import { Box, Card, Chip, IconButton, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useLocale, useTranslations } from 'next-intl';
import type { Product } from '@/services/productService';
import { formatProductPrice, productImageUrl, swatchColor } from '@/lib/product-format';
import styles from "./ProductsHub.module.css";
import ProductFavoriteButton from './ProductFavoriteButton';
import type { FavoriteType } from '@/services/favoriteService';

export default function ProductCard({ product, heading = "h2", oneLine = false, hub = false, onFavorite, designQuery: chosen }: {
  product: Product; heading?: "h2" | "h3"; oneLine?: boolean; hub?: boolean; onFavorite?: (removing: boolean) => void;
  /** Products already chosen, for a design card outside the listing. */
  designQuery?: string;
}) {
  const t = useTranslations('common.products');
    const locale = useLocale();
  const [brokenImage, setBrokenImage] = useState<string>();
  const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const listing = !!product.kind;
  const href = product.kind === 'design'
    ? '/designs/' + encodeURIComponent(product.slug) + (chosen ?? '')
    : product.kind === 'raw' ? '/products/' + encodeURIComponent(product.slug) + '?variant=' + product.variant_id
    : '/products/' + encodeURIComponent(product.slug) + (listing && product.variant_id ? '?variant=' + product.variant_id : product.deal ? '?deal=1' : '');
  const unavailable = product.is_purchasable === false;
  const pricing = useTranslations('common.pricing');
  const price = (n: number) => `${formatProductPrice(n, locale)} ${t('toman')}`;

  const card = (
    <Card component="article" className={hub && !unavailable ? styles.card : undefined} sx={{
      position: 'relative', height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.75,
      p: hub ? 0 : 'calc(var(--radius-lg) - var(--radius-sm))', borderRadius: 'var(--radius-lg)',
      outline: hub ? undefined : '1px solid var(--line)', outlineOffset: '-1px',
      boxShadow: 'var(--shadow-card)', bgcolor: unavailable ? 'var(--neutral-bg)' : 'var(--paper-0)',
      color: 'var(--ink-900)', filter: unavailable ? 'grayscale(1)' : undefined,
    }}>
      <Box sx={{
        position: 'relative', width: '100%', bgcolor: 'var(--paper-100)',
        aspectRatio: hub ? (product.kind === 'design' ? '1.42' : '1.2') : { xs: '4 / 3', lg: '16 / 9' }, borderRadius: hub ? 0 : 'var(--radius-sm)',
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
        {unavailable && <Chip label={t('unavailable')} size="small" sx={{ position: 'absolute', bottom: 4, insetInlineStart: 4 }} />}
        <ProductFavoriteButton product={product} type={(product.kind as FavoriteType | undefined) ?? 'ready'} onToggle={onFavorite} sx={{ position: 'absolute', zIndex: 1, insetInlineEnd: hub ? 6 : 4, insetBlockStart: hub ? 6 : 4, ...(hub && { minWidth: 44, minHeight: 44, background: "var(--directory-glass)", boxShadow: "var(--directory-small-shadow)", backdropFilter: "blur(6px)" }) }} />
      </Box>

      {!!product.colors?.length && (
        <Box component="ul" role="list" aria-label={t('availableColors')} sx={{
          m: 0, p: 0, ...(hub && { order: 1, px: 1.5 }), listStyle: 'none', display: 'flex', flexWrap: 'wrap', gap: 0.5,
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
        ...(hub && { px: 1.5, pt: 0.5 }), overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: listing || oneLine ? 1 : 2, overflow: 'hidden',
      }}>
        <Link href={href} locale={product.locale === locale ? undefined : product.locale} prefetch={false} style={{ color: 'inherit', textDecoration: 'none' }}>{product.name}</Link>
      </Typography>
      {listing && <Box component={Link} href={href} locale={product.locale === locale ? undefined : product.locale} prefetch={false} aria-label={product.name}
        sx={{ position: 'absolute', inset: 0, '&:focus-visible': { outline: '2px solid var(--ink-900)', outlineOffset: -3 } }} />}
      {product.kind === 'design' && product.designer_name && <Typography variant="caption" sx={{ position: 'relative', ...(hub && { px: 1.5, color: 'var(--directory-muted)', '& a': { color: 'inherit' } }) }}>
        {product.designer_slug ? <Link href={'/designers/' + encodeURIComponent(product.designer_slug)}>{product.designer_name}</Link> : product.designer_name}
      </Typography>}
      {product.kind !== 'design' && product.category_name && (
        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere', ...(hub && { order: 1, px: 1.5, fontSize: '0.75rem' }) }}>{product.category_name}</Typography>
      )}

      <Box sx={{ mt: 'auto', ...(hub && { order: 2, px: 1, pb: 1 }), display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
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
        <IconButton component={Link} href={href} locale={product.locale === locale ? undefined : product.locale} prefetch={false}
          aria-label={t('openProduct', { name: product.name })}
          sx={{
            flexShrink: 0, width: hub ? 44 : 40, height: hub ? 44 : 40, borderRadius: 'var(--radius-pill)',
            bgcolor: 'var(--yellow-500)', color: 'common.black',
            '&:hover': { bgcolor: 'var(--yellow-400)' },
            '&.Mui-focusVisible': { outline: '2px solid var(--ink-900)', outlineOffset: '-3px' },
          }}>
          <AddIcon aria-hidden="true" />
        </IconButton>
      </Box>
    </Card>
  );

  return card;
}
