'use client';
import { useState, useEffect } from 'react';
import { Alert, Box, Button, LinearProgress, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useRouter } from '@/i18n/routing';
import { Link } from '@/i18n/routing';
import { call, queue, type Detail } from '@/services/studioWorks';
import Preview from '@/components/designer/works/Preview';
import { useTranslations } from "next-intl";



const path = '/grdl-pnl/catalog/designs/queue/';
export default function WorkReview({ id, onDecision }: { id: number; onDecision?: () => void }) {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const panelText = useTranslations("panel.workReview");
  const reasons = [panelText("poorQuality"), panelText("layoutMismatch"), panelText("checkLicense")];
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
  if (!detail) return error ? <Alert severity="error">{panelText("loadFailed")}</Alert> : <LinearProgress />;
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
    {detail.brand && !pending && <Button component={Link} href={path + id + '/edit/'}>{panelText("editBrandDesign")}</Button>}
    {detail.reviewer && <Alert severity="info">{panelText("openedBy")} {detail.reviewer}</Alert>}
    {error && <Alert severity="error">{panelText("saveFailed")}</Alert>}
    <Typography>{draft.description} · {draft.tags?.join('، ')}</Typography>
    <Typography>{file?.original_name} · {file?.width} × {file?.height} {panelText("factor")} {draft.factor / 100}</Typography>
    <Typography>{draft.custom ? panelText("customizationEnabled") : panelText("customizationDisabled")} · {draft.auto ? panelText("automaticPublishing") : panelText("manualPublishing")}</Typography>
    {draft.source && <Stack gap={1}><Typography>{panelText("originalDesign")}</Typography><Box sx={{ width: 180 }}><Preview file={draft.source} admin /></Box></Stack>}
    {selected.map(model => {
      const previous = products[model.id];
      return <Paper variant="outlined" sx={{ p: 2 }} key={model.id}>
        <Stack gap={2}>
          <Typography variant="h6">{model.name} · {model.ppi} {interfaceText("ppi")}</Typography>
          <Stack direction="row" gap={2}>
            {previous && <Box sx={{ flex: 1 }}><Typography>{panelText("currentVersion")} {previous.snapshot.name}</Typography>
              <Preview file={previous.snapshot.file} admin />
            </Box>}
            <Box sx={{ flex: 1 }}><Typography>{panelText("newVersion")} {draft.name}</Typography>
              <Preview file={draft.file} admin model={model} choice={draft.models[model.id]} />
            </Box>
          </Stack>
          <Typography>{panelText("buyerPrice")} {model.estimate?.unit} {panelText("netIncome")} {model.estimate?.design} {panelText("toman")}</Typography>
          <Typography>{draft.allowed.includes(model.id) && draft.custom ? panelText("customizable") : panelText("readyProductOnly")}</Typography>
          {pending && <TextField label={panelText("modelRevisionReason")} value={issues[model.id] ?? ''} onChange={e => setIssues({ ...issues, [model.id]: e.target.value })} />}
          {previous && <Button disabled={busy || !reason.trim()} onClick={() => send('control', { action: 'stop', product: previous.product_id, reason })}>{panelText("stopProduct")}</Button>}
        </Stack>
      </Paper>;
    })}
    <TextField label={panelText("revisionReason")} multiline value={reason} onChange={e => setReason(e.target.value)} />
    <Stack direction="row" flexWrap="wrap">{reasons.map(text => <Button key={text} onClick={() => setReason(text)}>{text}</Button>)}</Stack>
    <Stack direction="row" flexWrap="wrap" gap={1}>
      {pending && <>
        <Button variant="contained" disabled={busy} onClick={() => send('decision', { decision: 'approve' })}>{panelText("approveAll")}</Button>
        <Button disabled={busy || !Object.keys(problems).length || Object.keys(problems).length >= selected.length}
          onClick={() => send('decision', { decision: 'partial', issues: problems })}>{panelText("approvePart")}</Button>
        <Button disabled={busy || !reason.trim()} onClick={() => send('decision', { decision: 'repair', reason })}>{panelText("requestChanges")}</Button>
      </>}
      <Button disabled={busy || !reason.trim()} onClick={() => send('control', { action: 'stop', reason })}>{panelText("stopDesign")}</Button>
      {/* A copyright report can also keep the pending income until it is settled (F-364). */}
      <Button color="warning" disabled={busy || !reason.trim() || !!work.income_held_at}
        onClick={() => send('control', { action: 'stop', reason, hold_income: true })}>{panelText("stopAndHoldIncome")}</Button>
      {work.income_held_at && <Button disabled={busy} onClick={() => send('control', { action: 'release_income' })}>{panelText("releaseIncome")}</Button>}
    </Stack>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      <TextField type="number" label={panelText("specialFactorLimit")} value={limit} onChange={e => setLimit(Number(e.target.value))} />
      <TextField select label={panelText("licenseBasis")} value={basis} onChange={e => setBasis(e.target.value)}>
        <MenuItem value="brand">{panelText("verifiedBrand")}</MenuItem><MenuItem value="limited">{panelText("limitedEdition")}</MenuItem>
      </TextField>
      <Button disabled={busy || limit < 301 || limit > 1000} onClick={() => send('control', { action: 'limit', limit, basis })}>{panelText("saveLicense")}</Button>
    </Stack>
  </Stack>;
}
