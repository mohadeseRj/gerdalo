'use client';

import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, FormGroup,
  FormHelperText, LinearProgress, MenuItem, Paper, Stack, TextField, Typography,
} from '@mui/material';
import { Link, useRouter } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';
import { hasPermission } from '@/lib/permissions';
import { PageUrls } from '@/lib/pages';
import { catalogDesignPage, catalogDesignService, type CatalogDesignDetail, type DesignAction } from '@/services/catalogDesignService';
import CatalogDesignImage from './CatalogDesignImage';
import { CatalogDesignStatus } from './CatalogDesignStatus';

const number = new Intl.NumberFormat('fa-IR');
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' });

export default function CatalogDesignReview({ designId, versionId }: { designId: number; versionId: number }) {
  const { user } = useAuth();
  const router = useRouter();
  const canApprove = hasPermission(user?.permissions, 'designers.designs.approve');
  const canReject = hasPermission(user?.permissions, 'designers.designs.reject');
  const [detail, setDetail] = useState<CatalogDesignDetail>();
  const [modelIds, setModelIds] = useState<number[]>([]);
  const [share, setShare] = useState('');
  const [dialog, setDialog] = useState<'reject' | 'deactivate'>();
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const [saving, setSaving] = useState(false);
  const [reload, setReload] = useState(0);

  function populate(item: CatalogDesignDetail) {
    setDetail(item);
    const savedIds = item.share_toman === null && item.status === 'pending_review' ? item.suggested_model_ids : item.model_ids;
    setModelIds(item.models.filter(model => savedIds.includes(model.id)).map(model => model.id));
    setShare(String(item.share_toman ?? item.suggested_share_toman ?? item.share_min_toman));
  }

  useEffect(() => {
    const request = new AbortController();
    catalogDesignService.show(designId, versionId, request.signal).then(item => {
      if (!request.signal.aborted) populate(item);
    }).catch(() => { if (!request.signal.aborted) setError('طرح دریافت نشد یا اجازهٔ دیدن آن را ندارید.'); });
    return () => request.abort();
  }, [designId, versionId, reload]);

  const closeDialog = () => {
    setDialog(undefined);
    setErrors({});
    setReason('');
  };

  async function review(action: DesignAction) {
    if (!detail || saving) return;
    setErrors({});
    setError('');
    setSaved('');
    const editing = action === 'approve' || action === 'settings';
    const amount = Number(share);
    if (editing) {
      const fields: Record<string, string[]> = {};
      if (!modelIds.length) fields.model_ids = ['حداقل یک کالای خام انتخاب کنید.'];
      if (!/^\d+$/.test(share) || !Number.isSafeInteger(amount) || amount < detail.share_min_toman || amount > detail.share_max_toman) {
        fields.share_toman = ['مبلغ را به تومان و در بازهٔ مجاز وارد کنید.'];
      }
      if (Object.keys(fields).length) { setErrors(fields); return; }
    }
    if (action === 'reject' && !reason.trim()) {
      setErrors({ reason: ['دلیل رد را بنویسید.'] });
      return;
    }
    setSaving(true);
    try {
      await catalogDesignService.review(detail, action, editing ? { model_ids: modelIds, share_toman: amount }
        : action === 'reject' ? { reason: reason.trim() } : {});
      populate(await catalogDesignService.show(designId, versionId));
      closeDialog();
      setSaved({ approve: 'طرح تأیید شد.', reject: 'طرح رد شد و دلیل برای طراح قابل مشاهده است.', settings: 'تنظیمات ذخیره شد.',
        deactivate: 'طرح غیرفعال شد.', reactivate: 'طرح دوباره فعال شد.' }[action]);
    } catch (failure) {
      if (failure instanceof ApiError && failure.errors) setErrors(failure.errors);
      if (failure instanceof ApiError && failure.status === 409) {
        setError('وضعیت طرح تغییر کرده است. صفحه را دوباره بارگذاری کنید.');
      } else if (!(failure instanceof ApiError) || !failure.errors) {
        setError('تغییر ذخیره نشد. دوباره تلاش کنید.');
      }
    } finally { setSaving(false); }
  }

  const resync = () => { closeDialog(); setDetail(undefined); setError(''); setReload(value => value + 1); };
  const feedback = error && <Alert severity="error" action={<Button onClick={resync}>بارگذاری دوباره</Button>}>{error}</Alert>;
  const editable = canApprove && (detail?.status === 'pending_review' || detail?.status === 'approved');
  const checked = (detail?.models ?? []).filter(model => modelIds.includes(model.id));
  const modelError = errors.model_ids?.[0] ?? Object.entries(errors).find(([field]) => field.startsWith('model_ids.'))?.[1][0];

  return <Stack gap={2.5}>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} justifyContent="space-between" alignItems={{ sm: 'center' }}>
      <Typography variant="h4" component="h1">بررسی طرح</Typography>
      <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogDesigns} sx={{ alignSelf: { xs: 'start', sm: 'center' } }}>بازگشت به طرح‌ها</Button>
    </Stack>
    {!dialog && feedback}
    {saved && <Alert severity="success">{saved}</Alert>}
    {!detail && !error && <LinearProgress aria-label="در حال دریافت طرح" />}
    {detail && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 2 }}>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack gap={2}>
          <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between">
            <Typography variant="h6" component="h2" sx={{ overflowWrap: 'anywhere' }}><bdi>{detail.title}</bdi></Typography>
            <CatalogDesignStatus status={detail.status} />
          </Stack>
          <Typography color="text.secondary">{detail.designer.name || 'طراح'} · {date.format(new Date(detail.created_at))}</Typography>
          {detail.versions.length > 1 && <TextField select size="small" label="نسخهٔ طرح" value={versionId} disabled={saving}
            onChange={event => router.push(catalogDesignPage(designId, Number(event.target.value)))}>
            {detail.versions.map(version => <MenuItem key={version.id} value={version.id}>نسخهٔ {number.format(version.version)}</MenuItem>)}
          </TextField>}
          <CatalogDesignImage item={detail} />
          {detail.review_reason && <Alert severity="warning">دلیل رد طرح: {detail.review_reason}</Alert>}
        </Stack>
      </Paper>
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack gap={2}>
          <Box component="fieldset" sx={{ border: 0, m: 0, p: 0, minWidth: 0 }} aria-describedby="design-print-hint">
            <Typography component="legend" variant="h6">روی کدام کالاهای خام قابل چاپ است؟</Typography>
            <FormHelperText id="design-print-hint">طرح برای ساخت محصول آماده روی کالاهای انتخاب‌شده در دسترس است.</FormHelperText>
            {editable ? <FormGroup sx={{ my: 1 }}>
              {detail.models.map(model => <FormControlLabel key={model.id} label={model.name} control={
                <Checkbox checked={modelIds.includes(model.id)} disabled={saving} onChange={(_, selected) => {
                  setModelIds(ids => selected ? [...ids, model.id] : ids.filter(id => id !== model.id));
                  setErrors(current => ({ ...current, model_ids: [] }));
                }} />
              } />)}
            </FormGroup> : checked.map(model => <Typography key={model.id}>{model.name}</Typography>)}
            {editable && !detail.models.length && <FormHelperText>برای این طرح کالای خامِ منتشرشده و قابل انتخاب وجود ندارد.</FormHelperText>}
            {!editable && !checked.length && <FormHelperText>کالایی ثبت نشده است.</FormHelperText>}
            {editable && detail.model_ids.some(id => !detail.models.some(model => model.id === id)) &&
              <Alert severity="warning">برخی کالاهای قبلی دیگر قابل انتخاب نیستند و با ذخیره از فهرست طرح برداشته می‌شوند.</Alert>}
            {modelError && <FormHelperText error>{modelError}</FormHelperText>}
          </Box>
          <TextField label="سهم طراح (تومان)" size="small" value={editable ? share : detail.share_toman === null ? '' : number.format(detail.share_toman)}
            error={!!errors.share_toman?.length} disabled={saving}
            slotProps={{ input: { readOnly: !editable }, htmlInput: { inputMode: 'numeric' } }}
            helperText={errors.share_toman?.[0] ?? (editable
              ? `مبلغ مجاز از ${number.format(detail.share_min_toman)} تا ${number.format(detail.share_max_toman)} تومان است.`
              : detail.share_toman === null ? 'هنوز مبلغی ثبت نشده است.' : undefined)}
            onChange={event => {
              const digits = event.target.value.replace(/[۰-۹٠-٩]/g, digit => String(digit.charCodeAt(0) & 15));
              setShare(digits);
              setErrors(current => ({ ...current, share_toman: [] }));
            }} />
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1} flexWrap="wrap">
            {detail.status === 'pending_review' && <>
              {canApprove && <Button variant="contained" loading={saving} onClick={() => void review('approve')}>تأیید</Button>}
              {canReject && <Button variant="outlined" color="error" disabled={saving} onClick={() => setDialog('reject')}>رد طرح</Button>}
            </>}
            {detail.status === 'approved' && canApprove && <>
              <Button variant="contained" loading={saving} onClick={() => void review('settings')}>ذخیرهٔ تنظیمات</Button>
              <Button color="warning" disabled={saving} onClick={() => setDialog('deactivate')}>غیرفعال کردن</Button>
            </>}
            {detail.status === 'inactive' && canApprove && <Button variant="contained" loading={saving} onClick={() => void review('reactivate')}>فعال کردن</Button>}
          </Stack>
        </Stack>
      </Paper>
    </Box>}
    <Dialog open={!!dialog} onClose={saving ? undefined : closeDialog} fullWidth maxWidth="xs">
      <Box component="form" onSubmit={event => { event.preventDefault(); if (dialog) void review(dialog); }}>
        <DialogTitle>{dialog === 'reject' ? 'رد طرح' : 'غیرفعال کردن طرح'}</DialogTitle>
        <DialogContent>
          {feedback}
          {dialog === 'reject' ? <TextField autoFocus fullWidth multiline minRows={3} margin="dense" label="دلیل رد"
            disabled={saving} value={reason} onChange={event => { setReason(event.target.value); setErrors({}); }}
            error={!!errors.reason?.length} helperText={errors.reason?.[0] ?? 'طراح این دلیل را می‌بیند.'}
            slotProps={{ htmlInput: { maxLength: 2000 } }} />
            : <Typography>این طرح برای ساخت محصول جدید قابل انتخاب نخواهد بود.</Typography>}
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog} disabled={saving}>انصراف</Button>
          <Button type="submit" color={dialog === 'reject' ? 'error' : 'warning'} variant="contained" loading={saving}>
            {dialog === 'reject' ? 'ثبت دلیل و رد طرح' : 'غیرفعال کردن'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  </Stack>;
}
