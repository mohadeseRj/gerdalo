'use client';

import { useEffect, useState } from 'react';
import { Alert, Autocomplete, Button, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { ApiError } from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { useAuth } from '@/contexts/AuthContext';
import { catalogBulk, type DiscountDraft, type DiscountInfo, type DiscountPreview, type Scope } from '@/services/catalogBulkService';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const labels = { product: panelMessages.catalogDiscounts.product, category: panelMessages.catalogDiscounts.category, color: panelMessages.catalogDiscounts.color };
const number = new Intl.NumberFormat('fa-IR');
const empty: DiscountDraft = { scope: 'product', targets: [], percent: 0, starts_at: '', ends_at: '' };
const date = (value: string) => new Date(value.replace(' ', 'T') + 'Z').toLocaleString('fa-IR');

export default function CatalogDiscounts() {
  const panelText = useTranslations("panel.catalogDiscounts");
  const { user, loading } = useAuth();
  const allowed = hasPermission(user?.permissions, 'catalog.products.update');
  const [info, setInfo] = useState<DiscountInfo>();
  const [draft, setDraft] = useState(empty);
  const [preview, setPreview] = useState<DiscountPreview>();
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    catalogBulk.discounts(controller.signal).then(setInfo).catch(() => {
      if (!controller.signal.aborted) setError(panelText("catalogDiscounts"));
    });
    return () => controller.abort();
  }, [allowed, reload]);

  function update(patch: Partial<DiscountDraft>) {
    setDraft(current => ({ ...current, ...patch }));
    setError('');
    setMessage('');
    setPreview(undefined);
  }

  async function submit(apply: boolean) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const result = await catalogBulk.discount({
        ...draft, starts_at: new Date(draft.starts_at).toISOString(), ends_at: new Date(draft.ends_at).toISOString(),
      }, apply);
      if (apply) {
        setMessage(panelText("catalogDiscounts2") + number.format(result.rows.length) + panelText("catalogDiscounts3"));
        setDraft(empty);
        setPreview(undefined);
        setReload(value => value + 1);
      } else setPreview(result);
    } catch (reason) {
      setPreview(undefined);
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {}).flat()[0] ?? reason.message : panelText("catalogDiscounts4"));
    } finally { setBusy(false); }
  }

  if (loading) return <LinearProgress />;
  if (!allowed) return <Alert severity="warning">{panelText("alert")}</Alert>;
  if (!info) return error ? <Alert severity="error">{error}</Alert> : <LinearProgress />;
  const options = {
    product: info.products.map(item => ({ id: String(item.id), name: item.name })),
    category: info.categories.map(item => ({ id: String(item.id), name: item.name })),
    color: info.colors.map(item => ({ id: item.key, name: item.labels.fa })),
  };
  return <Stack gap={2} sx={{ minWidth: 0, width: '100%', overflow: 'hidden' }}>
    <Typography variant="h4" component="h1">{panelText("typography")}</Typography>
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack gap={2}>
        <TextField select label={panelText("label")} value={draft.scope} disabled={busy}
          onChange={event => update({ scope: event.target.value as Scope, targets: [] })}>
          {(Object.keys(labels) as Scope[]).map(scope => <MenuItem key={scope} value={scope}>{labels[scope]}</MenuItem>)}
        </TextField>
        <Autocomplete multiple options={options[draft.scope]} disabled={busy} getOptionLabel={item => item.name}
          isOptionEqualToValue={(a, b) => a.id === b.id} value={options[draft.scope].filter(item => draft.targets.includes(item.id))}
          onChange={(_, selected) => update({ targets: selected.map(item => item.id) })}
          renderInput={params => <TextField {...params} label={labels[draft.scope]} />} />
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          <TextField fullWidth type="number" label={panelText("label2")} value={draft.percent || ''} disabled={busy}
            onChange={event => update({ percent: Number(event.target.value) })} slotProps={{ htmlInput: { min: 1, max: 100, step: 1 } }} />
          {(['starts_at', 'ends_at'] as const).map(key => <TextField key={key} fullWidth type="datetime-local"
            label={key === 'starts_at' ? panelText("label3") : panelText("label4")} value={draft[key]} disabled={busy}
            slotProps={{ inputLabel: { shrink: true } }} onChange={event => update({ [key]: event.target.value })} />)}
        </Stack>
        <Typography variant="body2">{panelText("typography2")}</Typography>
        {error && <Alert severity="error">{error}</Alert>}
        {message && <Alert severity="success">{message}</Alert>}
        <Button variant="outlined" disabled={busy || !draft.targets.length || !draft.percent || !draft.starts_at || !draft.ends_at}
          onClick={() => submit(false)}>{panelText("button")}</Button>
        {preview && <>
          <TableContainer>
            <Table size="small" sx={{ minWidth: 650 }}>
              <TableHead><TableRow>{[panelText("product"), panelText("tableRow"), panelText("tableRow2"), panelText("tableRow3"), panelText("tableRow4"), panelText("tableRow5")].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead>
              <TableBody>{preview.rows.map(row => <TableRow key={row.variant_id + ':' + row.product_id}>
                <TableCell>{row.name}</TableCell><TableCell sx={{ overflowWrap: 'anywhere', maxWidth: 220 }}>{[row.color, row.size].filter(Boolean).join(' / ') || row.sku}</TableCell>
                <TableCell>{number.format(row.original)}</TableCell><TableCell>{number.format(row.discount)}</TableCell>
                <TableCell>{number.format(row.percent)}{panelText("tableCell")}</TableCell><TableCell>{number.format(row.final)}</TableCell>
              </TableRow>)}</TableBody>
            </Table>
          </TableContainer>
          <Button variant="contained" disabled={busy} onClick={() => submit(true)}>{panelText("button2")}</Button>
        </>}
      </Stack>
    </Paper>
    <Typography variant="h6">{panelText("typography3")}</Typography>
    {!info.rules.length ? <Typography>{panelText("typography4")}</Typography> :
      <TableContainer component={Paper} variant="outlined">
        <Table size="small" sx={{ minWidth: 600 }}><TableBody>{info.rules.map((rule, index) => <TableRow key={index}>
          <TableCell>{labels[rule.scope]} · {options[rule.scope].find(item => item.id === rule.target)?.name ?? rule.target}</TableCell>
          <TableCell>{number.format(rule.percent)}{panelText("tableCell")}</TableCell><TableCell>{date(rule.starts_at)}</TableCell><TableCell>{date(rule.ends_at)}</TableCell>
        </TableRow>)}</TableBody></Table>
      </TableContainer>}
  </Stack>;
}
