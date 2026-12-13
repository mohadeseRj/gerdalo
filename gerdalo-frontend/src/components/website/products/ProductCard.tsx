"use client";

import { Link } from '@/i18n/routing';
import { useState } from 'react';
import { Box, Card, Chip, IconButton, Tooltip, Typography } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { useLocale, useTranslations } from 'next-intl';
import type { Product } from '@/services/productService';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';
import ProductFavoriteButton from './ProductFavoriteButton';

const persianColorKeywords = new Map([
  ['سفید', 'white'], ['مشکی', 'black'], ['سیاه', 'black'], ['خاکستری', 'gray'], ['طوسی', 'gray'],
  ['قرمز', 'red'], ['زرد', 'yellow'], ['آبی', 'blue'], ['سبز', 'green'], ['نارنجی', 'orange'],
  ['بنفش', 'purple'], ['صورتی', 'pink'], ['قهوه‌ای', 'brown'],
]);

function swatchColor(label: string, swatch: string) {
  const value = persianColorKeywords.get(label) ?? swatch;
  return /^[a-z]+$|^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(value) ? value : undefined;
}

export default function ProductCard({ product, heading = "h2" }: { product: Product; heading?: "h2" | "h3" }) {
  const t = useTranslations('common.products');
  const detail = useTranslations('common.productDetail');
  const locale = useLocale();
  const [brokenImage, setBrokenImage] = useState<string>();
  const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const href = `/products/${product.slug}`;
  const unavailable = product.is_purchasable === false;
  const price = (n: number) => `${formatProductPrice(n, locale)} ${t('toman')}`;

  const card = (
    <Card component="article" sx={{
      height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', gap: 0.75,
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
        <ProductFavoriteButton product={product} sx={{ position: 'absolute', insetInlineEnd: 4, insetBlockStart: 4 }} />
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
        overflowWrap: 'anywhere', display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: 2, overflow: 'hidden',
      }}>
        {unavailable ? product.name : (
          <Link href={href} prefetch={false} style={{ color: 'inherit', textDecoration: 'none' }}>{product.name}</Link>
        )}
      </Typography>
      {product.category_name && (
        <Typography variant="caption" color="text.secondary" sx={{ overflowWrap: 'anywhere' }}>{product.category_name}</Typography>
      )}

      <Box sx={{ mt: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 0.5 }}>
        <Box sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          {product.has_discount && product.original_price !== null && (
            <Typography component="del" variant="caption" sx={{ display: 'block', color: 'var(--ink-400)' }}
              aria-label={`${t('original')}: ${price(product.original_price)}`}>{price(product.original_price)}</Typography>
          )}
          <Typography sx={{ fontWeight: 700, fontSize: { xs: '0.875rem', md: '1rem' } }}>
            {product.final_price === null ? t('unpriced') : price(product.final_price)}
          </Typography>
        </Box>
        <IconButton component={unavailable ? 'button' : Link}
          {...(unavailable ? { disabled: true } : { href, prefetch: false })}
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

  return unavailable ? (
    <Tooltip describeChild title={detail('unavailable')} followCursor disableFocusListener disableTouchListener
      slotProps={{ tooltip: { sx: { bgcolor: 'var(--ink-900)', color: 'var(--paper-0)', borderRadius: 'var(--radius-pill)' } } }}>
      {card}
    </Tooltip>
  ) : card;
}
