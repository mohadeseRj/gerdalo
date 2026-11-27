"use client";
import { useState } from 'react';
import { Box, Card, CardContent, Chip, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import type { Product } from '@/services/productService';
import { formatProductPrice, productImageUrl } from '@/lib/product-format';

export default function ProductCard({ product }: { product: Product }) {
  const t = useTranslations('common.products');
  const locale = useLocale();
  const [broken, setBroken] = useState(false);
  const image = productImageUrl(product.main_image_url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');
  const price = (n: number) => `${formatProductPrice(n, locale)} ${t('toman')}`;
  return <Card component="article" sx={{ height: '100%', minWidth: 0, borderRadius: 'var(--radius-lg)',
    border: '1px solid var(--line)', boxShadow: 'var(--shadow-card)', bgcolor: 'var(--paper-0)', overflow: 'hidden' }}>
    <Box sx={{ position: 'relative', bgcolor: 'var(--paper-100)', aspectRatio: '1', display: 'grid', placeItems: 'center' }}>
      {image && !broken ? <Box component="img" src={image} alt={product.name} loading="lazy" onError={() => setBroken(true)}
        sx={{ width: '100%', height: '100%', objectFit: 'contain', position: 'absolute', p: 1 }} />
        : <Typography color="text.secondary" variant="body2">{t('noImage')}</Typography>}
      {product.has_discount && <Chip label={t('discountLabel', { percent: formatProductPrice(product.discount_percent, locale) })}
        size="small" sx={{ position: 'absolute', insetInlineStart: 8, top: 8, bgcolor: 'var(--yellow-500)', color: 'var(--ink-900)', fontWeight: 700 }} />}
    </Box>
    <CardContent sx={{ p: { xs: 1.5, md: 2 }, '&:last-child': { pb: 2 } }}>
      <Typography variant="caption" color="text.secondary">{product.category_name}</Typography>
      <Typography component="h2" sx={{ fontWeight: 700, fontSize: { xs: '0.875rem', md: '1rem' }, overflowWrap: 'anywhere', my: 1, minHeight: '2.8em' }}>{product.name}</Typography>
      <Stack spacing={0.5} alignItems="flex-start">
        {product.has_discount && product.original_price !== null && <Typography component="del" variant="body2" color="text.secondary"
          aria-label={`${t('original')}: ${price(product.original_price)}`}>{price(product.original_price)}</Typography>}
        <Typography sx={{ fontWeight: 800, fontSize: { xs: '0.875rem', md: '1rem' } }}>{product.final_price === null ? t('unpriced') : price(product.final_price)}</Typography>
      </Stack>
    </CardContent>
  </Card>;
}
