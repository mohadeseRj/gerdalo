'use client';
import { useState, useEffect } from 'react';
import { Alert, Box, Button, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useRouter } from '@/i18n/routing';
import { Link } from '@/i18n/routing';
import { call, queue, type Detail } from '@/services/studioWorks';
import Preview from '@/components/designer/works/Preview';

const reasons = ['کیفیت فایل پایین است', 'چیدمان با محل چاپ تطابق ندارد', 'مجوز استفاده از طرح را بررسی کن'];
const path = '/grdl-pnl/catalog/designs/queue/';
export default function WorkReview({ id, onDecision }: { id: number; onDecision?: () => void }) {
  const router = useRouter();
  const [detail, setDetail] = useState<Detail>();
  const [error, setError] = useState(false);
  const [issues, setIssues] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [limit, setLimit] = useState(300);
  const [basis, setBasis] = useState('brand');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setError(false);
    call<Detail>(queue + '/' + id, undefined, 'GET', controller.signal).then(data => {
      setDetail(data);
      setLimit(data.work.factor_limit);
      setIssues({});
      setReason('');
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => controller.abort();
  }, [id, reload]);
  if (!detail) return error ? <Alert severity="error">دریافت طرح ممکن نشد.</Alert> : <LinearProgress />;
  const { work, designer, models, products, file } = detail;
  const draft = work.draft;
  async function send(action: string, data: object) {
    setBusy(true);
    setError(false);
    try {
      const result = await call<{ next?: number }>(queue + '/' + id + '/' + action, { revision: work.revision, ...data });
      if (action === 'decision' && onDecision) onDecision();
      else if (action === 'decision') router.push(path + (result.next ? result.next + '/' : ''));
      else setReload(n => n + 1);
    } catch { setError(true); } finally { setBusy(false); }
  }
  const pending = work.status === 'pending_review';
  const selected = models.filter(m => draft.models[m.id]);
  const problems = Object.fromEntries(Object.entries(issues).filter(([, value]) => value.trim()));
  return <Stack gap={2}>
    <Typography variant="h5">{work.name} · {designer?.first_name} {designer?.last_name}</Typography>
    {detail.brand && !pending && <Button component={Link} href={path + id + '/edit/'}>ویرایش طرح گردالو</Button>}
    {detail.reviewer && <Alert severity="info">باز شده توسط {detail.reviewer}</Alert>}
    {error && <Alert severity="error">ثبت تغییر انجام نشد. مجوز و اطلاعات را بررسی کنید.</Alert>}
    <Typography>{draft.description} · {draft.tags?.join('، ')}</Typography>
    <Typography>{file?.original_name} · {file?.width} × {file?.height} · ضریب {draft.factor / 100}</Typography>
    <Typography>{draft.custom ? 'شخصی‌سازی مجاز' : 'شخصی‌سازی غیرفعال'} · {draft.auto ? 'انتشار خودکار' : 'انتشار دستی'}</Typography>
    {draft.source && <Stack gap={1}><Typography>طرح اولیه</Typography><Box sx={{ width: 180 }}><Preview file={draft.source} admin /></Box></Stack>}
    {selected.map(model => {
      const previous = products[model.id];
      return <Paper variant="outlined" sx={{ p: 2 }} key={model.id}>
        <Stack gap={2}>
          <Typography variant="h6">{model.name} · {model.ppi} PPI</Typography>
          <Stack direction="row" gap={2}>
            {previous && <Box sx={{ flex: 1 }}><Typography>نسخهٔ فعلی · {previous.snapshot.name}</Typography>
              <Preview file={previous.snapshot.file} admin />
            </Box>}
            <Box sx={{ flex: 1 }}><Typography>نسخهٔ تازه · {draft.name}</Typography>
              <Preview file={draft.file} admin model={model} choice={draft.models[model.id]} />
            </Box>
          </Stack>
          <Typography>قیمت نمایشی به خریدار {model.estimate?.unit} · درآمد خالص تسویه {model.estimate?.design} تومان</Typography>
          <Typography>{draft.allowed.includes(model.id) && draft.custom ? 'مجاز برای شخصی‌سازی' : 'فقط محصول آماده'}</Typography>
          {pending && <TextField label="دلیل اصلاح این مدل" value={issues[model.id] ?? ''} onChange={e => setIssues({ ...issues, [model.id]: e.target.value })} />}
          {previous && <Button disabled={busy || !reason.trim()} onClick={() => send('control', { action: 'stop', product: previous.product_id, reason })}>توقف محصول</Button>}
        </Stack>
      </Paper>;
    })}
    <TextField label="دلیل اصلاح یا توقف طرح" multiline value={reason} onChange={e => setReason(e.target.value)} />
    <Stack direction="row" flexWrap="wrap">{reasons.map(text => <Button key={text} onClick={() => setReason(text)}>{text}</Button>)}</Stack>
    <Stack direction="row" flexWrap="wrap" gap={1}>
      {pending && <>
        <Button variant="contained" disabled={busy} onClick={() => send('decision', { decision: 'approve' })}>تأیید همه</Button>
        <Button disabled={busy || !Object.keys(problems).length || Object.keys(problems).length >= selected.length}
          onClick={() => send('decision', { decision: 'partial', issues: problems })}>تأیید بخشی</Button>
        <Button disabled={busy || !reason.trim()} onClick={() => send('decision', { decision: 'repair', reason })}>نیاز به اصلاح</Button>
      </>}
      <Button disabled={busy || !reason.trim()} onClick={() => send('control', { action: 'stop', reason })}>توقف طرح</Button>
      {/* A copyright report can also keep the pending income until it is settled (F-364). */}
      <Button color="warning" disabled={busy || !reason.trim() || !!work.income_held_at}
        onClick={() => send('control', { action: 'stop', reason, hold_income: true })}>توقف طرح و نگه داشتن درآمد</Button>
      {work.income_held_at && <Button disabled={busy} onClick={() => send('control', { action: 'release_income' })}>آزاد کردن درآمد نگه‌داشته‌شده</Button>}
    </Stack>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      <TextField type="number" label="سقف ضریب ویژه (درصد)" value={limit} onChange={e => setLimit(Number(e.target.value))} />
      <TextField select label="مبنای مجوز" value={basis} onChange={e => setBasis(e.target.value)}>
        <MenuItem value="brand">برند تأییدشده</MenuItem><MenuItem value="limited">نسخهٔ محدود</MenuItem>
      </TextField>
      <Button disabled={busy || limit < 301 || limit > 1000} onClick={() => send('control', { action: 'limit', limit, basis })}>ثبت مجوز</Button>
    </Stack>
  </Stack>;
}
