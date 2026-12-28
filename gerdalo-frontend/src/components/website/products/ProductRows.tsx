"use client";

import { Box, Card, CardActionArea, Skeleton, Stack, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { SectionError } from '@/components/common/SectionFeedback';
import { Link } from '@/i18n/routing';
import apiClient from '@/lib/api-client';
import { productApiPath } from '@/lib/product-locale';
import type { Product, ProductRows as Rows } from '@/services/productService';
import ProductCard from './ProductCard';
import ProductsHubRow from './ProductsHubRow';

export type RowKey = keyof Rows;

/** One request feeds the suggestion rows; it starts when they come near the screen. */
export function useProductRows(productId: number, eager: boolean) {
  const locale = useLocale();
  const [rows, setRows] = useState<Rows>();
  const [failed, setFailed] = useState(false);
  const [near, setNear] = useState(false);
  const [retry, setRetry] = useState(0);
  const anchor = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!anchor.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true); }, { rootMargin: '600px' });
    observer.observe(anchor.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!near && !eager) return;
    const abort = new AbortController();
    setFailed(false);
    apiClient<Rows>(productApiPath(`products/${productId}/rows`, locale), { publicRequest: true, disable401Redirect: true, signal: abort.signal })
      .then(result => { if (!abort.signal.aborted) setRows(result); })
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [productId, locale, near, eager, retry]);

  return { rows, failed, anchor, retry: () => { setFailed(false); setRetry(value => value + 1); } };
}

type Item = Product | { id: number; remix: string };

export function ProductRow({ productId, name, rows, href, remix }: {
  productId: number; name: RowKey; rows: Rows | undefined; href?: string; remix?: string;
}) {
  const t = useTranslations('common.productDetail');
  const locale = useLocale();
  const items = rows?.[name];
  if (!items?.length) return null;
  const titles = { same_design: 'sameDesign', similar: 'similar', designer: 'byDesigner', companions: 'companions' } as const;
  const list: Item[] = remix ? [...items.slice(0, 11), { id: -1, remix }] : items;
  return <ProductsHubRow<Item> id={`row-${name}`} cacheKey={`product-${productId}-${name}-${locale}`} title={t(titles[name])} href={href}
    initial={list} load={async () => list} errorMessage={t('rowError')}
    render={item => 'remix' in item
      ? <Card variant="outlined" sx={{ height: '100%', borderRadius: 'var(--radius-lg)' }}>
        <CardActionArea component={Link} href={item.remix} prefetch={false} sx={{ height: '100%', p: 2, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
          <Typography fontWeight={800}>{t('remixCard')}</Typography>
        </CardActionArea>
      </Card>
      : <ProductCard product={item} heading="h3" oneLine />} />;
}

export function RowsFeedback({ rows, failed, retry }: { rows: Rows | undefined; failed: boolean; retry: () => void }) {
  const t = useTranslations('common.productDetail');
  if (failed) return <SectionError message={t('rowError')} retryLabel={t('retry')} retry={retry} />;
  if (rows) return null;
  return <Stack direction="row" gap={1.5} aria-hidden="true">
    {[0, 1, 2, 3].map(index => <Box key={index} sx={{ flex: 1, display: { xs: index > 1 ? 'none' : 'block', sm: 'block' } }}><Skeleton variant="rounded" height={220} /></Box>)}
  </Stack>;
}
