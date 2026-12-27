'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { Link } from '@/i18n/routing';
import { PageUrls } from '@/lib/pages';
import { prices, type PriceInfo, type PriceRates } from '@/services/priceService';
import { ApiError } from '@/lib/api-client';
import PriceEditor, { editRates } from './PriceEditor';

export default function PriceTables() {
  const { user } = useAuth();
  const canEdit = hasPermission(user?.permissions, 'catalog.variants.manage');
  const canView = hasPermission(user?.permissions, 'catalog.variants.view');
  const [models, setModels] = useState<{ id: number; name: string; price_ready: boolean }[]>();
  const [id, setId] = useState(0);
  const [table, setTable] = useState<PriceInfo>();
  const [rates, setRates] = useState<PriceRates>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    prices.models(controller.signal).then(setModels).catch(() => {
      if (!controller.signal.aborted) setError('دریافت فهرست مدل‌ها انجام نشد.');
    });
    return () => controller.abort();
  }, [canView]);
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setTable(undefined);
    setRates(undefined);
    setError('');
    setMessage('');
    prices.table(id, controller.signal).then(info => {
      setTable(info);
      setRates(editRates(info.rates));
    }).catch(() => {
      if (!controller.signal.aborted) setError('دریافت جدول انجام نشد.');
    });
    return () => controller.abort();
  }, [id]);

  async function save() {
    if (!table || !rates || busy) return;
    setBusy(true);
    setError('');
    try {
      const updated = await prices.apply(id, table.revision, rates);
      setTable(updated);
      setRates(editRates(updated.rates));
      setModels(items => items?.map(item => item.id === id ? { ...item, price_ready: true } : item));
      setMessage('نسخهٔ ' + updated.revision + ' اعمال شد.');
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : 'ذخیرهٔ جدول انجام نشد.');
    } finally { setBusy(false); }
  }

  if (!canView) return <Alert severity="warning">دسترسی به جدول‌های قیمت ندارید.</Alert>;
  return <Stack gap={2}>
    <Typography variant="h4" component="h1">جدول‌های قیمت</Typography>
    <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogBulk} sx={{ alignSelf: 'start' }}>قیمت و موجودی گروهی</Button>
    {error && <Alert severity="error">{error}</Alert>}
    {message && <Alert severity="success">{message}</Alert>}
    {!error && (!models || (!!id && !table)) && <LinearProgress />}
    {models?.length === 0 && <Alert severity="info">هنوز مدل پایه‌ای ثبت نشده است.</Alert>}
    {!!models?.length && <TextField select label="محصول پایه" value={id || ''} disabled={busy} onChange={event => setId(Number(event.target.value))}>
      {models.map(m => <MenuItem key={m.id} value={m.id}>{m.name}{m.price_ready ? '' : ' · قیمت ناقص'}</MenuItem>)}
    </TextField>}
    {table && rates && <>
      {!table.ready && <Alert severity="warning">قیمت ناقص است. تا تکمیل جدول، قیمت قبلی نمایش داده می‌شود و خرید بسته است.</Alert>}
      <PriceEditor key={id} id={id} rates={rates} variants={table.variants} disabled={!canEdit || busy} busy={busy}
        onChange={next => { setMessage(''); setRates(next); }} onApply={save} />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="h6">نسخه‌های جدول</Typography>
        {table.versions.map(v => <Stack key={v.revision} direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }} justifyContent="space-between">
          <Typography>نسخهٔ {v.revision} · {v.editor} · {new Date(v.created_at).toLocaleString('fa')}</Typography>
          <Button disabled={!canEdit || busy || v.revision === table.revision} onClick={async () => {
            setBusy(true);
            try {
              const old = await prices.version(id, v.revision);
              const restored = editRates(old);
              restored.additions = Object.fromEntries(table.variants.map(item => [item.key, old.additions[item.key] ?? 0]));
              setRates(restored);
              setMessage('نسخهٔ ' + v.revision + ' بارگذاری شد. برای ثبت نسخهٔ تازه، «اعمال» را بزنید.');
            } catch { setError('دریافت نسخه انجام نشد.'); }
            finally { setBusy(false); }
          }}>برگشت به این نسخه</Button>
        </Stack>)}
      </Paper>
    </>}
  </Stack>;
}
