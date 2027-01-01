'use client';
import { useEffect, useState } from 'react';
import { Alert, Box, Button, LinearProgress, MenuItem, Pagination, Paper, Stack, TextField, Typography } from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import { Link } from '@/i18n/routing';
import { call, queue, states, studio, type List } from '@/services/studioWorks';
import Preview from './Preview';
import ResponseEstimate from './ResponseEstimate';

export default function WorkList({ admin = false, pendingOnly = false }: { admin?: boolean; pendingOnly?: boolean }) {
  const panelText = useTranslations("studio.workList");
  const t = useTranslations('studio');
  const fmt = useFormatter();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState(() => {
    if (pendingOnly) return 'pending_review';
    const filter = !admin && typeof window !== 'undefined' ? new URLSearchParams(location.search).get('status') : null;
    return filter && states.includes(filter) ? filter : '';
  });
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [data, setData] = useState<List>();
  const [error, setError] = useState(false);
  const [busy, setBusy] = useState(false);
  const endpoint = admin ? queue : studio;
  const path = admin ? '/grdl-pnl/catalog/designs/queue/' : '/studio/designs/selling/';
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    const timer = setTimeout(() => {
      call<List>(endpoint + '?' + new URLSearchParams({ q: search, status, page: String(page) }), undefined, 'GET', controller.signal)
        .then(setData).catch(() => { if (!controller.signal.aborted) setError(true); });
    }, search ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [endpoint, search, status, page, reload]);
  async function act(id: number, action: string, revision: number) {
    if (busy) return;
    setBusy(true);
    try {
      const result = await call<{ id: number }>(studio + '/' + id + '/' + action, { revision });
      if (action === 'copy') location.assign((document.documentElement.lang === 'en' ? '/en' : '') + path + result.id + '/');
      setReload(n => n + 1);
    } catch { setError(true); } finally { setBusy(false); }
  }
  if (pendingOnly && !error && data && !data.items.data.length) return null;
  return <Stack gap={2} sx={{ pb: pendingOnly ? 0 : 8 }}>
    {pendingOnly ? <Typography variant="h6" component="h2">{panelText("pendingDesigns")}</Typography> : <>
      <Stack direction="row" justifyContent="space-between" flexWrap="wrap" gap={1}>
        <Typography variant="h5" component="h1">{admin ? panelText("reviewQueue") : t('designs')}</Typography>
        {!admin && <Button component={Link} href={path + 'new/'} variant="contained">{t('new')}</Button>}
        {admin && <Button component={Link} href={path + 'topics/'}>{panelText("topics")}</Button>}
        {admin && <Button component={Link} href={path + 'new/'}>{panelText("createBrandDesign")}</Button>}
      </Stack>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
        <TextField label={t('search')} value={search} onChange={e => { setSearch(e.target.value); setPage(1); }} />
        <TextField label={t('status')} select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} sx={{ minWidth: 200 }}>
          <MenuItem value="">{t('all')}</MenuItem>
          {states.map(s => <MenuItem value={s} key={s}>{t(s)}</MenuItem>)}
        </TextField>
      </Stack>
    </>}
    {error && <Alert severity="error" action={<Button onClick={() => setReload(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>}
    {!data && !error && <LinearProgress />}
    {data?.invites.map(item => <Alert key={item.work} severity="info" action={!item.accepted &&
      <Button disabled={busy} onClick={() => act(item.work, 'accept', item.revision)}>{t('accept')}</Button>}>
      {item.name} · {t('share')} {fmt.number(item.weight / 100)}{panelText("percent")} · {t(item.accepted ? 'accepted' : 'waiting')}
      {item.earnings.map(row => <Typography key={row.model}>{row.model} · {fmt.number(row.amount)} {t('currency')}</Typography>)}
    </Alert>)}
    {data && !data.items.data.length && <Alert severity="info">{t('empty')}</Alert>}
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', lg: 'repeat(4,minmax(0,1fr))' }, gap: 2 }}>
      {data?.items.data.map(item => <Paper key={item.id} variant="outlined" sx={{ p: 2, minWidth: 0 }}>
        <Preview file={item.file} admin={admin} />
        <Typography fontWeight={700} noWrap>{item.name || t('draft')}</Typography>
        <Typography>{t(item.status)} · {fmt.number(item.count)} {t('products')}</Typography>
        {item.response_estimate && <ResponseEstimate estimate={item.response_estimate} />}
        {item.price != null && <Typography>{t('amount')} {fmt.number(item.price)} {t('currency')}</Typography>}
        {item.reason && <Alert severity="warning">{item.reason}</Alert>}
        <Stack direction="row" flexWrap="wrap">
          <Button component={Link} href={path + item.id + '/'}>{admin || item.status === 'pending_review' ? t('review') : t(item.status === 'draft' ? 'continue' : 'edit')}</Button>
          {!admin && <>
            {item.status === 'draft' && <Button disabled={busy} onClick={() => act(item.id, 'copy', item.revision)}>{t('copy')}</Button>}
            {['draft', 'rejected'].includes(item.status) && !item.count && <Button disabled={busy} onClick={() => {
              if (confirm(t('confirm'))) void act(item.id, 'delete', item.revision);
            }}>{t('delete')}</Button>}
            {item.status === 'pending_review' && <Button disabled={busy} onClick={() => act(item.id, 'withdraw', item.revision)}>{t('withdraw')}</Button>}
            {item.status === 'published' && <Button disabled={busy} onClick={() => act(item.id, 'stop', item.revision)}>{t('stop')}</Button>}
            {item.slug && <Button component={Link} href={'/products/' + item.slug + '/'}>{t('view')}</Button>}
            {['approved', 'stopped'].includes(item.status) && !item.reason && <Button disabled={busy} onClick={() => act(item.id, 'publish', item.revision)}>{t('publish')}</Button>}
          </>}
        </Stack>
      </Paper>)}
    </Box>
    {data && data.items.last_page > 1 && <Pagination count={data.items.last_page} page={page} onChange={(_, p) => setPage(p)} />}
  </Stack>;
}
