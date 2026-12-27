'use client';

import { useEffect, useState } from 'react';
import { Alert, Button, Checkbox, LinearProgress, MenuItem, Paper, Stack, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography } from '@mui/material';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { ApiError } from '@/lib/api-client';
import { catalogBulk, type BulkPreview, type BulkRow } from '@/services/catalogBulkService';

const labels = { stock: 'موجودی', production: 'تولید', design: 'طراحی', platform: 'پلتفرم', packaging: 'بسته‌بندی' };
const number = new Intl.NumberFormat('fa-IR');
const keyOf = (row: BulkRow) => [row.model_id, row.kind, row.variant_id, row.tier].join(':');
const describe = (row: BulkRow) => row.kind === 'stock' ? 'ترکیب ' + row.variant_id : 'از تعداد ' + number.format(row.tier ?? 1);

export default function CatalogBulk() {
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
      if (!controller.signal.aborted) setError('دریافت فهرست مدل‌ها انجام نشد.');
    });
    return () => controller.abort();
  }, [canView]);
  useEffect(() => {
    if (!id || !canView) return;
    const controller = new AbortController();
    setRows([]);
    setBusy(true);
    catalogBulk.rows(id, controller.signal).then(setRows).catch(() => {
      if (!controller.signal.aborted) setError('دریافت ردیف‌ها انجام نشد.');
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
        setNotice(number.format(result.changes.length) + ' ردیف ثبت شد.');
        reset();
        setReload(value => value + 1);
      } else setPreview(result);
    } catch (reason) {
      setPreview(undefined);
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {}).flat()[0] ?? reason.message : 'عملیات انجام نشد.');
    } finally { setBusy(false); }
  }

  if (loading) return <LinearProgress />;
  if (!canView) return <Alert severity="warning">دسترسی به جدول قیمت و موجودی ندارید.</Alert>;
  const editable = rows.filter(canEdit);
  return <Stack gap={2} sx={{ minWidth: 0, width: '100%', overflow: 'hidden' }}>
    <Typography variant="h4" component="h1">قیمت و موجودی گروهی</Typography>
    {error && <Alert severity="error">{error}</Alert>}
    {notice && <Alert severity="success">{notice}</Alert>}
    {busy && <LinearProgress />}
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
      <TextField select label="محصول پایه" value={id || ''} disabled={busy} sx={{ minWidth: { sm: 220 } }}
        onChange={event => { reset(); setNotice(''); setId(Number(event.target.value)); }}>
        <MenuItem value={0}>همهٔ مدل‌ها برای خروجی</MenuItem>
        {models?.map(item => <MenuItem key={item.id} value={item.id}>{item.name}{item.price_ready ? '' : ' · قیمت ناقص'}</MenuItem>)}
      </TextField>
      <Button variant="outlined" disabled={busy || !models?.length} onClick={async () => {
        setBusy(true);
        try { await catalogBulk.export(id); }
        catch { setError('دریافت اکسل انجام نشد. برای خروجی بیش از ۵۰۰۰ ردیف یک مدل انتخاب کنید.'); }
        finally { setBusy(false); }
      }}>خروجی اکسل</Button>
      <Button component="label" variant="outlined" disabled={busy}>
        ورود فایل اکسل
        <input hidden type="file" accept=".xlsx" onChange={event => {
          const chosen = event.target.files?.[0];
          if (chosen) { reset(); setNotice(''); setFile(chosen); }
          event.target.value = '';
        }} />
      </Button>
    </Stack>
    {file ? <Stack direction="row" gap={1} alignItems="center">
      <Typography sx={{ overflowWrap: 'anywhere' }}>{file.name}</Typography>
      <Button disabled={busy} onClick={reset}>انصراف از ورود فایل</Button>
    </Stack> : !!id && <>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <TextField type="number" label="مبلغ یا تعداد ردیف‌های انتخابی" value={amount} disabled={busy}
          onChange={event => setAmount(event.target.value)} />
        <Button disabled={busy || !selected.length || amount === ''} onClick={() =>
          edit(Object.fromEntries(selected.map(key => [key, amount])))}>تغییر ردیف‌های انتخابی</Button>
      </Stack>
      <TableContainer component={Paper} variant="outlined" sx={{ minWidth: 0, maxWidth: '100%' }}>
        <Table size="small" sx={{ minWidth: 690 }}>
          <TableHead><TableRow>
            <TableCell><Checkbox disabled={busy || !editable.length} checked={editable.length > 0 && selected.length === editable.length}
              slotProps={{ input: { 'aria-label': 'انتخاب همه' } }} onChange={event => setSelected(event.target.checked ? editable.map(keyOf) : [])} /></TableCell>
            {['نوع', 'شناسه و پله', 'رزرو', 'مقدار فعلی', 'مقدار تازه'].map(label => <TableCell key={label}>{label}</TableCell>)}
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
      {!rows.length && !busy && <Typography>ردیفی برای این مدل ثبت نشده است.</Typography>}
    </>}
    <Button variant="outlined" disabled={busy || (!file && !Object.keys(changes).length)} onClick={() => submit(false)}>پیش‌نمایش تغییرات</Button>
    {preview && <Stack gap={1}>
      {preview.errors.map((item, index) => <Alert key={index} severity="error">ردیف {number.format(item.line)} · {item.message}</Alert>)}
      {!preview.changes.length && !preview.errors.length && <Alert severity="info">تغییری پیدا نشد.</Alert>}
      {preview.changes.map(row => <Typography key={keyOf(row)}>
        مدل {number.format(row.model_id)} · {labels[row.kind]} · {describe(row)} · {number.format(row.amount)} ← {number.format(row.after)}
      </Typography>)}
      <Button variant="contained" disabled={busy || !!preview.errors.length || !preview.changes.length}
        onClick={() => submit(true)}>تأیید و ثبت تغییرات</Button>
    </Stack>}
  </Stack>;
}
