"use client";
import { Link } from '@/i18n/routing';
import { useState } from 'react';
import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import type { Product } from '@/services/productService';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';

export default function ProductCard({ product, heading = "h2" }: { product: Product; heading?: "h2" | "h3" }) {
  const t = useTranslations('common.products');
  const detail = useTranslations('common.productDetail');
  const locale = useLocale();
  const [broken, setBroken] = useState(false);
  const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const price = (n: number) => `${formatProductPrice(n, locale)} ${t('toman')}`;
  return <Card component="article" sx={{ height: '100%', minWidth: 0, display: 'flex', flexDirection: 'column', borderRadius: 'var(--radius-lg)',
    border: '1px solid var(--line)', boxShadow: 'var(--shadow-card)', bgcolor: 'var(--paper-0)', overflow: 'hidden' }}>
    <Box sx={{ position: 'relative', bgcolor: 'var(--paper-100)', aspectRatio: { xs: '4 / 3', lg: '16 / 9' },
      maxHeight: { xs: 148, lg: 168 }, flexShrink: 0, overflow: 'hidden', display: 'grid', placeItems: 'center' }}>
      {image && !broken ? <Box sx={{ position: 'absolute', inset: { xs: 6, md: 8 }, overflow: 'hidden' }}>
        <Box component="img" src={image} alt={product.name} loading="lazy" onError={() => setBroken(true)}
          sx={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%',
            maxHeight: '100%', objectFit: 'contain' }} />
      </Box>
        : <Typography color="text.secondary" variant="body2">{t('noImage')}</Typography>}
      {product.has_discount && <Chip label={t('discountLabel', { percent: formatProductPrice(product.discount_percent, locale) })}
        size="small" sx={{ position: 'absolute', insetInlineStart: 8, top: 8, bgcolor: 'var(--yellow-500)', color: 'var(--ink-900)', fontWeight: 700 }} />}
    </Box>
    <CardContent sx={{ flex: 1, display: 'flex', flexDirection: 'column', p: { xs: 1, md: 1.5 },
      '&:last-child': { pb: { xs: 1, md: 1.5 } } }}>
      {product.category_name && <Typography variant="caption" color="text.secondary">{product.category_name}</Typography>}
      <Typography component={heading} sx={{ fontWeight: 700, fontSize: { xs: '0.875rem', md: '1rem' },
        lineHeight: 1.4, overflowWrap: 'anywhere', mt: 0.25, mb: 0.75 }}><Link href={`/products/${product.slug}`} prefetch={false} style={{ color: 'inherit', textDecoration: 'none' }}>{product.name}</Link></Typography>
      <Stack spacing={0.25} alignItems="flex-start" sx={{ mt: 'auto' }}>
        {product.has_discount && product.original_price !== null && <Typography component="del" variant="body2" color="text.secondary"
          aria-label={`${t('original')}: ${price(product.original_price)}`}>{price(product.original_price)}</Typography>}
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '0.875rem', md: '1rem' } }}>{product.final_price === null ? t('unpriced') : price(product.final_price)}</Typography>
        {product.is_purchasable === false && <Typography variant="caption" color="text.secondary">{detail('unavailable')}</Typography>}
      </Stack>
    </CardContent>
  </Card>;
}
