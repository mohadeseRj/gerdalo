'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { ApiError } from '@/lib/api-client';
import { catalogBulk, type BulkPreview, type BulkRow } from '@/services/catalogBulkService';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const labels = { stock: panelMessages.catalogBulk.stock, production: panelMessages.catalogBulk.production, design: panelMessages.catalogBulk.design, platform: panelMessages.catalogBulk.platform, packaging: panelMessages.catalogBulk.packaging };
const number = new Intl.NumberFormat('fa-IR');
const keyOf = (row: BulkRow) => [row.model_id, row.kind, row.variant_id, row.tier].join(':');
const describe = (row: BulkRow) => row.kind === 'stock' ? panelMessages.catalogBulk.describe + row.variant_id : panelMessages.catalogBulk.describe2 + number.format(row.tier ?? 1);

export default function CatalogBulk() {
  const panelText = useTranslations("panel.catalogBulk");
  const { user, loading } = useAuth();
  const canView = hasPermission(user?.permissions, 'catalog.variants.view');
  const canEdit = (row: BulkRow) => hasPermission(user?.permissions, row.kind === 'stock' ? 'catalog.inventory.adjust' : 'catalog.variants.manage');
  const [models, setModels] = useState<{ id: number; name: string; price_ready: boolean }[]>();
  const [id, setId] = useState(0);
  const [rows, setRows] = useState<BulkRow[]>([]);
  const [changes, setChanges] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState<string[]>([]);
  const [amount, setAmount] = useState('');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState<BulkPreview>();
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    if (!canView) return;
    const controller = new AbortController();
    catalogBulk.models(controller.signal).then(setModels).catch(() => {
      if (!controller.signal.aborted) setError(panelText("catalogBulk"));
    });
    return () => controller.abort();
  }, [canView]);
  useEffect(() => {
    if (!id || !canView) return;
    const controller = new AbortController();
    setRows([]);
    setBusy(true);
    catalogBulk.rows(id, controller.signal).then(setRows).catch(() => {
      if (!controller.signal.aborted) setError(panelText("catalogBulk2"));
    }).finally(() => { if (!controller.signal.aborted) setBusy(false); });
    return () => controller.abort();
  }, [canView, id, reload]);

  function reset() {
    setSelected([]);
    setChanges({});
    setAmount('');
    setFile(undefined);
    setPreview(undefined);
    setError('');
  }

  function edit(values: Record<string, string>) {
    setChanges(current => ({ ...current, ...values }));
    setPreview(undefined);
    setNotice('');
    setError('');
  }

  async function submit(apply: boolean) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      const entries = rows.filter(row => keyOf(row) in changes).map(({ label: _label, reserved: _reserved, ...row }) =>
        ({ ...row, amount: changes[keyOf(row)] === '' ? -1 : Number(changes[keyOf(row)]) }));
      const result = await catalogBulk.bulk(file ?? entries, apply);
      if (apply) {
        setNotice(number.format(result.changes.length) + panelText("catalogBulk3"));
        reset();
        setReload(value => value + 1);
      } else setPreview(result);
    } catch (reason) {
      setPreview(undefined);
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {}).flat()[0] ?? reason.message : panelText("catalogBulk4"));
    } finally { setBusy(false); }
  }

  if (loading) return <LinearProgress />;
  if (!canView) return <Alert severity="warning">{panelText("alert")}</Alert>;
  const editable = rows.filter(canEdit);
  return <Stack gap={2} sx={{ minWidth: 0, width: '100%', overflow: 'hidden' }}>
    <Typography variant="h4" component="h1">{panelText("typography")}</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {busy && <LinearProgress />}
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
      <TextField select label={panelText("label")} value={id || ''} disabled={busy} sx={{ minWidth: { sm: 220 } }}
        onChange={event => { reset(); setNotice(''); setId(Number(event.target.value)); }}>
        <MenuItem value={0}>{panelText("menuItem")}</MenuItem>
        {models?.map(item => <MenuItem key={item.id} value={item.id}>{item.name}{item.price_ready ? '' : panelText("menuItem2")}</MenuItem>)}
      </TextField>
      <Button variant="outlined" disabled={busy || !models?.length} onClick={async () => {
        setBusy(true);
        try { await catalogBulk.export(id); }
        catch { setError(panelText("onClick")); }
        finally { setBusy(false); }
      }}>{panelText("button")}</Button>
      <Button component="label" variant="outlined" disabled={busy}>

       {panelText("button2")}
        <input hidden type="file" accept=".xlsx" onChange={event => {
          const chosen = event.target.files?.[0];
          if (chosen) { reset(); setNotice(''); setFile(chosen); }
          event.target.value = '';
        }} />
      </Button>
    </Stack>
    {file ? <Stack direction="row" gap={1} alignItems="center">
      <Typography sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography>
      <Button disabled={busy} onClick={reset}>{panelText("button3")}</Button>
    </Stack> : !!id && <>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <TextField type="number" label={panelText("label2")} value={amount} disabled={busy}
          onChange={event => setAmount(event.target.value)} />
        <Button disabled={busy || !selected.length || amount === ''} onClick={() =>
          edit(Object.fromEntries(selected.map(key => [key, amount])))}>{panelText("button4")}</Button>
      </Stack>
      <TableContainer component={Paper} variant="outlined" sx={{ minWidth: 0, maxWidth: '100%' }}>
        <Table size="small" sx={{ minWidth: 690 }}>
          <TableHead><TableRow>
            <TableCell><Checkbox disabled={busy || !editable.length} checked={editable.length > 0 && selected.length === editable.length}
              slotProps={{ input: { 'aria-label': panelText("arialabel") } }} onChange={event => setSelected(event.target.checked ? editable.map(keyOf) : [])} /></TableCell>
            {[panelText("tableRow"), panelText("tableRow2"), panelText("tableRow3"), panelText("tableRow4"), panelText("tableRow5")].map(label => <TableCell key={label}>{label}</TableCell>)}
          </TableRow></TableHead>
          <TableBody>{rows.map(row => {
            const key = keyOf(row);
            return <TableRow key={key}>
              <TableCell><Checkbox disabled={busy || !canEdit(row)} checked={selected.includes(key)}
                slotProps={{ input: { 'aria-label': describe(row) } }}
                onChange={event => setSelected(current => event.target.checked ? [...current, key] : current.filter(k => k !== key))} /></TableCell>
              <TableCell>{labels[row.kind]}</TableCell><TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 230 }}>{describe(row)} · {row.label}</TableCell>
              <TableCell>{row.reserved == null ? '—' : number.format(row.reserved)}</TableCell>
              <TableCell>{number.format(row.amount)}</TableCell>
              <TableCell><TextField size="small" type="number" value={changes[key] ?? row.amount} disabled={busy || !canEdit(row)}
                slotProps={{ htmlInput: { min: row.reserved ?? 0, 'aria-label': labels[row.kind] + ' ' + describe(row) } }}
                onChange={event => edit({ [key]: event.target.value })} /></TableCell>
            </TableRow>;
          })}</TableBody>
        </Table>
      </TableContainer>
      {!rows.length && !busy && <Typography>{panelText("typography2")}</Typography>}
    </>}
    <Button variant="outlined" disabled={busy || (!file && !Object.keys(changes).length)} onClick={() => submit(false)}>{panelText("button5")}</Button>
    {preview && <Stack gap={1}>
      {preview.errors.map((item, index) => <Alert key={index} severity="error">{panelText("alert2")} {number.format(item.line)} · {item.message}</Alert>)}
      {!preview.changes.length && !preview.errors.length && <Alert severity="info">{panelText("alert3")}</Alert>}
      {preview.changes.map(row => <Typography key={keyOf(row)}>

       {panelText("typography3")} {number.format(row.model_id)} · {labels[row.kind]} · {describe(row)} · {number.format(row.amount)} ← {number.format(row.after)}
      </Typography>)}
      <Button variant="contained" disabled={busy || !!preview.errors.length || !preview.changes.length}
        onClick={() => submit(true)}>{panelText("button6")}</Button>
    </Stack>}
  </Stack>;
}
