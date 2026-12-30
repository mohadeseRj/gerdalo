'use client';

import { joinList } from '@/lib/joinList';
import { Alert, Box, Button, Chip, Pagination, Paper, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useOrderFormat } from '@/components/website/account/orders/useOrderFormat';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/i18n/routing';
import { productImageUrl } from '@/lib/product-format';
import { designPacks, type DesignRequest } from '@/services/designPackService';
import DesignStep from './DesignStep';
import OrderPreview from '@/components/website/account/orders/OrderPreview';

/** Design orders bought with a pack, under the same order number as in "my orders" (F-315). */
export default function DesignRequests() {
  const t = useTranslations('common.designPacks');
  const orders = useTranslations('common.accountOrders');
  const format = useOrderFormat();
  const { user, loading } = useAuth();
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ data: DesignRequest[]; current_page: number; last_page: number }>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';

  useEffect(() => {
    setFailed(false);
    if (loading || !user) return;
    const abort = new AbortController();
    designPacks.requests(format.locale, page, abort.signal).then(setResult)
      .catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [loading, user?.id, format.locale, page, retry]); // eslint-disable-line react-hooks/exhaustive-deps

  return <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
    <Stack spacing={2}>
      <Typography component="h1" variant="h5" fontWeight={800}>{t('requestsTitle')}</Typography>
      {failed || (!loading && !user) ? <Alert severity="error" action={user && <Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('requestsError')}</Alert>
        : !result ? <Typography role="status">{t('loading')}</Typography>
          : !result.data.length ? <Stack gap={1.5} alignItems="flex-start">
            <Typography color="text.secondary">{t('requestsEmpty')}</Typography>
            <Button component={Link} href="/products?type=raw" variant="contained">{t('ownDesign')}</Button>
          </Stack>
            : <>
              <Stack component="ul" spacing={2} sx={{ listStyle: 'none', m: 0, p: 0 }}>
                {result.data.map(request => <Paper component="li" key={request.id} variant="outlined" sx={{ p: 2 }}>
                  <Stack spacing={1.5}>
                    <Stack direction="row" gap={1} flexWrap="wrap" alignItems="center" justifyContent="space-between">
                      <Typography component="h2" fontWeight={700}>{orders('orderNumber', { number: format.number(request.id) })}</Typography>
                      <Stack direction="row" gap={1} flexWrap="wrap">
                        {request.urgent && <Chip size="small" label={t('urgentOrder')} sx={{ bgcolor: 'var(--yellow-500)', color: 'var(--on-yellow)' }} />}
                        <Chip size="small" variant="outlined" label={orders(`statuses.${request.status}`)} />
                      </Stack>
                    </Stack>
                    {request.items.map((item, index) => {
                      const source = productImageUrl(item.image, api);
                      return <Stack key={index} direction="row" gap={1.5} alignItems="center">
                        <Box sx={{ width: 48, height: 48, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                          {source && <Box component="img" src={source} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
                        </Box>
                        <Typography variant="body2" sx={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                          {item.name} · {orders('quantity', { count: format.count(item.quantity) })}
                        </Typography>
                      </Stack>;
                    })}
                    {request.items.some(item => item.previews.length > 0) && <Stack direction="row" gap={1} flexWrap="wrap">
                      {request.items.flatMap(item => item.previews.map(page => <OrderPreview key={`${item.line}-${page.page}`}
                        order={request.id} line={item.line} page={page.page} alt={orders('preview', { name: page.name })} size={92} />))}
                    </Stack>}
                    <Typography variant="body2" color="text.secondary">
                      {[joinList(request.packs, format.locale), format.date(request.created_at), format.money(request.total)].filter(Boolean).join(' · ')}
                    </Typography>
                    <DesignStep order={request.id} design={request.design} onSaved={() => setRetry(value => value + 1)} />
                    <Button component={Link} href={`/account/orders/${request.id}`} size="small" variant="outlined" sx={{ alignSelf: 'flex-start' }}>{orders('details')}</Button>
                  </Stack>
                </Paper>)}
              </Stack>
              {result.last_page > 1 && <Pagination count={result.last_page} page={result.current_page} onChange={(_, next) => { setResult(undefined); setPage(next); }} />}
            </>}
    </Stack>
  </Paper>;
}
