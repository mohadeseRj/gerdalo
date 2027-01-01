'use client';
import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, LinearProgress, MenuItem, Paper, Slider, Stack, TextField, Typography } from '@mui/material';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { notFound, useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { uploadDesign } from '@/services/designerWorkflowService';
import { call, initial, options, queue, studio, type Detail, type Draft, type Model, type Options, type Partner, type Placement, type Work } from '@/services/studioWorks';
import PrintTemplate from '../PrintTemplate';
import Preview from './Preview';
import ResponseEstimate from './ResponseEstimate';

const steps = ['file', 'models', 'price', 'review'];
const defaultChoice = (model: Model): Placement => {
  const colors = Object.keys(model.colors);
  return { colors, cover: colors[0], x: 50, y: 50, scale: 100 };
};

export default function WorkForm({ id, brand = false }: { id?: number; brand?: boolean }) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const endpoint = brand ? queue + '/brand' : studio;
  const home = brand ? '/grdl-pnl/catalog/designs/queue/' : '/studio/designs/selling/';
  const t = useTranslations('studio');
  const locale = useLocale();
  const fmt = useFormatter();
  const search = useSearchParams();
  const project = brand ? null : search.get('project');
  const [work, setWork] = useState<Work>();
  const [draft, setDraft] = useState<Draft>(initial);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [models, setModels] = useState<Options>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number>();
  const [dirty, setDirty] = useState(false);
  const [editing, setEditing] = useState<number>();
  const [ready, setReady] = useState(!id && !project);
  const [retryFile, setRetryFile] = useState<File>();
  const [fileName, setFileName] = useState('');
  const [missing, setMissing] = useState(false);
  const [reload, setReload] = useState(0);
  const [tagText, setTagText] = useState('');
  const lock = useRef(false);
  const version = useRef(0);
  const readOnly = work?.status === 'pending_review';
  const step = draft.step;
  const selected = models?.models.filter(m => draft.models[m.id]) ?? [];
  const weight = 10000 - partners.reduce((sum, p) => sum + p.weight, 0);
  const price = (n: number) => fmt.number(n) + ' ' + t('currency');

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    if (id) {
      call<Detail>((brand ? queue : studio) + '/' + id, undefined, 'GET', signal).then(data => {
        setWork(data.work);
        setDraft({ ...initial, ...data.work.draft });
        setTagText(data.work.draft.tags?.join('، ') ?? '');
        setPartners(data.work.partners ?? []);
        setFileName(data.file?.original_name ?? '');
        setReady(true);
      }).catch(failure => {
        if (signal.aborted) return;
        if (failure instanceof ApiError && failure.status === 404) setMissing(true);
        else setError('error');
      });
    } else if (project) {
      call<{ file: number; name: string; source?: number }>(studio + '/import/' + project, {}, 'POST', signal).then(data => {
        setDraft({ ...initial, ...data });
        setReady(true);
        setDirty(true);
      }).catch(() => { if (!signal.aborted) setError('error'); });
    }
    return () => controller.abort();
  }, [id, project, reload]);

  useEffect(() => {
    if (!ready) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      options(draft, work?.id, controller.signal, endpoint).then(result => {
        if (!controller.signal.aborted) setModels(result);
      }).catch(() => { if (!controller.signal.aborted) setError('error'); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [ready, work?.id, draft.file, draft.factor, draft.models, reload]);

  function change(data: Partial<Draft>) {
    version.current++;
    setDraft(old => ({ ...old, ...data }));
    setError('');
    setDirty(true);
  }

  async function save(send = false) {
    if (lock.current || progress != null) return;
    lock.current = true;
    setBusy(true);
    const key = version.current;
    try {
      const current = !dirty && work ? work : await call<Work>(endpoint + (work ? '/' + work.id : ''), {
        ...draft, revision: work?.revision ?? 0, partners: partners.map(({ id, weight }) => ({ id, weight })),
      }, work ? 'PUT' : 'POST');
      if (!work) history.replaceState(null, '', (locale === 'en' ? '/en' : '') + home + current.id + (brand ? '/edit/' : '/'));
      setWork(current);
      if (key === version.current) {
        setDirty(false);
        setPartners(current.partners ?? []);
        if (send) setWork(await call<Work>(endpoint + '/' + current.id + '/submit', { revision: current.revision }));
      }
      setError('');
    } catch (e) {
      setError(e instanceof ApiError && e.status === 409 ? 'conflict' : 'error');
    } finally { lock.current = false; setBusy(false); }
  }

  useEffect(() => {
    if (!dirty || busy || error || progress != null || weight <= 0) return;
    const timer = setTimeout(() => void save(), 650);
    return () => clearTimeout(timer);
  }, [dirty, draft, partners, busy, error, progress, weight]);

  useEffect(() => {
    if (!dirty && progress == null) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, progress]);

  async function upload(file: File) {
    const type = models?.models.find(m => m.type)?.type ?? models?.upload_type;
    if (!type) { setError('unavailable'); return; }
    setRetryFile(undefined);
    setError('');
    setProgress(0);
    try {
      const result = await uploadDesign(file, type, null, setProgress, new AbortController().signal, false, brand ? endpoint + '/upload' : undefined);
      setFileName(result.original_name);
      change({ file: result.id, rights: false, matches: false });
    } catch (failure) {
      setRetryFile(file);
      setError(failure instanceof ApiError && failure.errors?.file?.[0] === 'design.exclusive' ? 'exclusiveArt' : 'uploadError');
    } finally { setProgress(undefined); }
  }

  function select(model: Model, enabled: boolean) {
    const next = { ...draft.models };
    if (enabled) next[model.id] = defaultChoice(model);
    else delete next[model.id];
    change({ models: next, allowed: enabled ? [...draft.allowed, model.id] : draft.allowed.filter(n => n !== model.id), matches: false });
  }
  function update(model: Model, data: Partial<Placement>) {
    change({ models: { ...draft.models, [model.id]: { ...draft.models[model.id], ...data } }, matches: false });
  }
  function next() {
    if (step === 1 && (!draft.name.trim() || !draft.file || !draft.style || !draft.topic)) return setError('first');
    if (step === 2 && (!selected.length || selected.some(m => m.reason))) return setError('noModels');
    if (step === 3 && weight <= 0) return setError('shares');
    change({ step: step + 1 });
  }
  if (missing) notFound();
  if (!ready || !models) return error ? <Alert severity="error" action={<Button onClick={() => setReload(n => n + 1)}>{t('retry')}</Button>}>{t(error)}</Alert> : <LinearProgress />;
  const disabled = readOnly || progress != null;
  const check = (key: 'auto' | 'custom' | 'rights' | 'matches') => <FormControlLabel label={t(key)} control={
    <Checkbox checked={draft[key]} disabled={disabled} onChange={e => change({ [key]: e.target.checked })} />} />;
  return <Stack gap={2} sx={{ pb: 9 }}>
    <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1}>
      <Typography variant="h5" component="h1">{draft.name || t('new')}</Typography>
      <Typography>{busy || dirty ? t('saving') : work ? t('saved') : ''}</Typography>
      <Button component={Link} href={home}>{t('designs')}</Button>
    </Stack>
    {work && <Alert severity="info">{t(work.status)} {work.stop_reason}</Alert>}
    <ResponseEstimate estimate={work?.response_estimate ?? models.response_estimate} />
    {work?.issues && Object.entries(work.issues).map(([id, issue]) => <Alert key={id} severity="warning">
      {models.models.find(m => m.id === Number(id))?.name} · {issue}</Alert>)}
    {!models.terms && <Alert severity="warning" action={<Button component={Link} href="/studio/terms/">{t('terms')}</Button>}>{t('termsNeeded')}</Alert>}
    {error && <Alert severity="error" action={<Button onClick={() => { if (retryFile) void upload(retryFile);
      else { setError(''); setReload(n => n + 1); } }}>{t('retry')}</Button>}>{t(error)}</Alert>}
    <Stack direction="row" gap={1} flexWrap="wrap">
      {steps.map((key, index) => <Button key={key} variant={index + 1 === step ? 'contained' : 'outlined'}
        disabled={!readOnly && index + 1 > step} onClick={() => readOnly ? setDraft({ ...draft, step: index + 1 }) : change({ step: index + 1 })}>
        {fmt.number(index + 1)} · {t(key)}</Button>)}
    </Stack>
    {step === 1 && <>
      <Button component="label" variant="outlined" disabled={disabled}>{t('upload')} · {fileName}
        <input hidden type="file" accept="image/png,image/webp,image/jpeg" onChange={e => {
          if (e.target.files?.[0]) void upload(e.target.files[0]);
          e.target.value = '';
        }} />
      </Button>
      {progress != null && <LinearProgress variant="determinate" value={progress} />}
      {draft.file && <Box sx={{ width: 140 }}><Preview file={draft.file} admin={brand} /></Box>}
      {models.models.filter(m => m.reason === 'quality').map(m => <Alert key={m.id} severity="warning">{m.name} · {t('quality')}</Alert>)}
      {(['name', 'english', 'description'] as const).map(key => <TextField key={key} label={t(key)} value={draft[key] ?? ''}
        disabled={disabled} multiline={key === 'description'} minRows={key === 'description' ? 3 : undefined}
        onChange={e => change({ [key]: e.target.value })} />)}
      {(['style', 'topic'] as const).map(key => <TextField select key={key} label={t(key)} disabled={disabled}
        value={draft[key] ?? ''} onChange={e => change({ [key]: Number(e.target.value) })}>
        {models.topics.filter(row => row.kind === key).map(row => <MenuItem key={row.id} value={row.id}>{locale === 'fa' ? row.fa : row.en}</MenuItem>)}
      </TextField>)}
      <TextField label={t('tags')} disabled={disabled} value={tagText} onChange={e => {
        setTagText(e.target.value);
        change({ tags: [...new Set(e.target.value.split(/[,،]/).map(s => s.trim()).filter(Boolean))].slice(0, 10) });
      }} />
      {!!models.collections?.length && <TextField select label={t('collection')} disabled={disabled}
        value={models.collections.some(row => row.id === draft.collection) ? draft.collection : ''}
        onChange={e => change({ collection: e.target.value === '' ? null : Number(e.target.value) })}>
        <MenuItem value="">{t('noCollection')}</MenuItem>
        {models.collections.map(row => <MenuItem key={row.id} value={row.id}>{row.name ?? `#${fmt.number(row.id)}`}</MenuItem>)}
      </TextField>}
    </>}
    {step === 2 && !readOnly && <Button onClick={() => {
      const suitable = models.models.filter(m => !m.reason);
      change({ models: Object.fromEntries(suitable.map(m => [m.id, draft.models[m.id] ?? defaultChoice(m)])),
        allowed: suitable.map(m => m.id), matches: false });
    }}>{t('choose')}</Button>}
    {step === 3 && <>
      <Typography>{t('factor')} · {draft.factor ? fmt.number(draft.factor / 100) : t('free')}</Typography>
      <Slider aria-label={t('factor')} min={0} step={5} max={work?.factor_limit ?? models?.factor_limit ?? 300} value={draft.factor}
        disabled={disabled} onChange={(_, factor) => change({ factor: Number(factor) })} />
      {check('custom')}
      <Typography>{t('customHelp')}</Typography>
      {draft.custom && <Typography>{t('allowed')}</Typography>}
      {draft.custom && selected.map(m => <FormControlLabel key={m.id} label={m.name} control={
        <Checkbox checked={draft.allowed.includes(m.id)} disabled={disabled} onChange={e => change({
          allowed: e.target.checked ? [...draft.allowed, m.id] : draft.allowed.filter(n => n !== m.id),
        })} />} />)}
      <Typography>{t('share')} · {fmt.number(weight / 100)}{t("workList.percent")}</Typography>
      {partners.map((p, index) => <Stack key={p.id} direction="row" flexWrap="wrap" gap={1} alignItems="center">
        <Typography>{models.partners.find(row => row.id === p.id)?.name}</Typography>
        <TextField type="number" label={t("workList.percent")} disabled={disabled} value={p.weight / 100} onChange={e => {
          setPartners(partners.map((row, i) => i === index ? { ...row, weight: Math.round(Number(e.target.value) * 100), accepted: false } : row));
          change({});
        }} />
        <Typography>{t(p.accepted ? 'accepted' : 'waiting')}</Typography>
        <Button disabled={disabled} onClick={() => { setPartners(partners.filter(row => row.id !== p.id)); change({}); }}>{t('remove')}</Button>
      </Stack>)}
      <TextField select label={t('add')} value="" disabled={disabled} onChange={e => {
        setPartners([...partners, { id: Number(e.target.value), weight: 1000 }]); change({});
      }}>
        {models.partners.filter(row => !partners.some(p => p.id === row.id)).map(row => <MenuItem value={row.id} key={row.id}>{row.name}</MenuItem>)}
      </TextField>
    </>}
    {step > 1 && <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(3,minmax(0,1fr))' }, gap: 2 }}>
      {(step === 2 ? models.models : selected).map(model => {
        const choice = draft.models[model.id];
        const estimate = model.estimate;
        return <Paper variant="outlined" sx={{ p: 2 }} key={model.id}>
          <Stack gap={1}>
            {step === 2 ? <FormControlLabel label={model.name} control={<Checkbox checked={!!choice}
              disabled={disabled || (!!model.reason && !choice)} onChange={e => select(model, e.target.checked)} />} />
              : <Typography fontWeight={700}>{model.name}</Typography>}
            {step === 2 && !brand && model.areas?.map((area, index) =>
              <PrintTemplate key={index} model={model.id} area={area} index={index} />)}
            <Preview model={model} file={draft.file} choice={choice} admin={brand}
              adjust={!disabled && step === 2 && editing === model.id ? data => update(model, data) : undefined} />
            {model.ppi && <Typography>{fmt.number(model.ppi)} {interfaceText("ppi")}</Typography>}
            {model.reason && <Alert severity="warning">{t(model.reason === 'price' ? 'incomplete' : model.reason)}</Alert>}
            {!model.reason && model.ppi && model.ppi < 150 && <Alert severity="warning">{t('warning')}</Alert>}
            {step === 2 && choice && <>
              <Stack direction="row" flexWrap="wrap">
                {Object.keys(model.colors).map(color => <FormControlLabel key={color} label={color || model.name} control={
                  <Checkbox checked={choice.colors.includes(color)} disabled={disabled || (choice.colors.length === 1 && choice.colors.includes(color))}
                    onChange={e => {
                      const colors = e.target.checked ? [...choice.colors, color] : choice.colors.filter(c => c !== color);
                      update(model, { colors, cover: colors.includes(choice.cover) ? choice.cover : colors[0] });
                    }} />} />)}
              </Stack>
              <TextField select label={t('cover')} value={choice.cover} disabled={disabled} onChange={e => update(model, { cover: e.target.value })}>
                {choice.colors.map(c => <MenuItem value={c} key={c}>{c || model.name}</MenuItem>)}
              </TextField>
              <Button onClick={() => setEditing(editing === model.id ? undefined : model.id)}>{t('adjust')}</Button>
              {editing === model.id && (['scale', 'x', 'y'] as const).map(key => <Box key={key}>
                <Typography>{t(key === 'x' ? 'horizontal' : key === 'y' ? 'vertical' : key)}</Typography>
                <Slider aria-label={t(key === "x" ? "horizontal" : key === "y" ? "vertical" : key)} min={key === 'scale' ? 1 : 0} max={100} disabled={disabled} value={choice[key]}
                  onChange={(_, value) => update(model, { [key]: Number(value) })} />
              </Box>)}
            </>}
            {step >= 3 && estimate && <Stack>
              <Typography>{t('buyer')} · {price(estimate.unit)}</Typography>
              <Typography>{t('net')} · {price(estimate.design)}</Typography>
              {partners.length > 0 && <Typography>{t('share')} · {price(Math.round(estimate.design * weight / 10000))}</Typography>}
            </Stack>}
          </Stack>
        </Paper>;
      })}
    </Box>}
    {step === 4 && <>
      <Typography>{t('custom')} · {draft.custom ? selected.filter(m => draft.allowed.includes(m.id)).map(m => m.name).join('، ') : '—'}</Typography>
      {check('rights')}{check('matches')}{check('auto')}
      {partners.some(p => !p.accepted) && <Alert severity="info">{t('waiting')}</Alert>}
    </>}
    <Stack direction="row" gap={1} flexWrap="wrap">
      {step > 1 && <Button onClick={() => readOnly ? setDraft({ ...draft, step: step - 1 }) : change({ step: step - 1 })}>{t('previous')}</Button>}
      {step < 4 && <Button disabled={progress != null} variant="contained" onClick={() => readOnly ? setDraft({ ...draft, step: step + 1 }) : next()}>{t('next')}</Button>}
      {!readOnly && <Button disabled={busy || !dirty || disabled} onClick={() => void save()}>{t('save')}</Button>}
      {step === 4 && !readOnly && <Button variant="contained" disabled={busy || disabled || !draft.rights || !draft.matches || !models.terms || partners.some(p => !p.accepted)}
        onClick={() => void save(true)}>{t('submit')}</Button>}
    </Stack>
  </Stack>;
}
