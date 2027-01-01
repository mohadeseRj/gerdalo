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
import { useTranslations } from "next-intl";

export default function PriceTables() {
  const panelText = useTranslations("panel.priceTables");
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
      if (!controller.signal.aborted) setError(panelText("priceTables"));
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
      if (!controller.signal.aborted) setError(panelText("priceTables2"));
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
      setMessage(panelText("priceTables3") + updated.revision + panelText("priceTables4"));
    } catch (reason) {
      setError(reason instanceof ApiError ? reason.message : panelText("priceTables5"));
    } finally { setBusy(false); }
  }

  if (!canView) return <Alert severity="warning">{panelText("alert")}</Alert>;
  return <Stack gap={2}>
    <Typography variant="h4" component="h1">{panelText("typography")}</Typography>
    <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogBulk} sx={{ alignSelf: 'start' }}>{panelText("button")}</Button>
    {error && <Alert severity="error">{error}</Alert>}
    {message && <Alert severity="success">{message}</Alert>}
    {!error && (!models || (!!id && !table)) && <LinearProgress />}
    {models?.length === 0 && <Alert severity="info">{panelText("alert2")}</Alert>}
    {!!models?.length && <TextField select label={panelText("label")} value={id || ''} disabled={busy} onChange={event => setId(Number(event.target.value))}>
      {models.map(m => <MenuItem key={m.id} value={m.id}>{m.name}{m.price_ready ? '' : panelText("menuItem")}</MenuItem>)}
    </TextField>}
    {table && rates && <>
      {!table.ready && <Alert severity="warning">{panelText("alert3")}</Alert>}
      <PriceEditor key={id} id={id} rates={rates} variants={table.variants} disabled={!canEdit || busy} busy={busy}
        onChange={next => { setMessage(''); setRates(next); }} onApply={save} />
      <Paper variant="outlined" sx={{ p: 2 }}>
        <Typography variant="h6">{panelText("typography2")}</Typography>
        {table.versions.map(v => <Stack key={v.revision} direction={{ xs: 'column', sm: 'row' }} gap={1} alignItems={{ sm: 'center' }} justifyContent="space-between">
          <Typography>{panelText("typography3")} {v.revision} · {v.editor} · {new Date(v.created_at).toLocaleString('fa')}</Typography>
          <Button disabled={!canEdit || busy || v.revision === table.revision} onClick={async () => {
            setBusy(true);
            try {
              const old = await prices.version(id, v.revision);
              const restored = editRates(old);
              restored.additions = Object.fromEntries(table.variants.map(item => [item.key, old.additions[item.key] ?? 0]));
              setRates(restored);
              setMessage(panelText("priceTables3") + v.revision + panelText("onClick"));
            } catch { setError(panelText("onClick2")); }
            finally { setBusy(false); }
          }}>{panelText("button2")}</Button>
        </Stack>)}
      </Paper>
    </>}
  </Stack>;
}
