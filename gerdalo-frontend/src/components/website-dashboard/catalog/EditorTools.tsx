'use client';

import { useState, useEffect, type FormEvent } from 'react';
import { Alert, Box, Button, Checkbox, FormControlLabel, MenuItem, Paper, Stack, TextField, Typography } from '@mui/material';
import { useAuth } from '@/contexts/AuthContext';
import { authService } from '@/services/auth.service';
import { hasPermission } from '@/lib/permissions';
import apiClient, { ApiError } from '@/lib/api-client';
import type { Catalog, Tool } from '@/lib/editor';
import { symbols, api } from '@/components/website/editor/library';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const endpoint = '/v1/admin/catalog/editor-tools';
const labels = { text: panelMessages.editorTools.text, font: panelMessages.editorTools.font, graphic: panelMessages.editorTools.graphic, template: panelMessages.editorTools.template };
const groups = { birthday: panelMessages.editorTools.birthday, love: panelMessages.editorTools.love, animals: panelMessages.editorTools.animals, nowruz: panelMessages.editorTools.nowruz };

function PrintSettings() {
  const interfaceText = useTranslations("panel.interfaceLabels");
  const panelText = useTranslations("panel.editorTools");
  const [settings, setSettings] = useState<Catalog>();
  const [result, setResult] = useState('');
  const url = endpoint + '/settings';
  useEffect(() => {
    apiClient<Catalog>(url, { requiresAuth: true, cache: 'no-store' }).then(setSettings)
      .catch(() => setResult(panelText("printSettings")));
  }, [url]);
  return <Paper variant="outlined" sx={{ p: 2 }}>
    <Typography variant="h6">{panelText("typography")}</Typography>
    {settings && <Stack gap={1}>
      <Typography>{panelText("typography2")} {settings.minimum} {panelText("typography3")} {settings.warning} {interfaceText("ppi")}</Typography>
      <TextField type="number" label={panelText("label")} value={settings.maxKb / 1024}
        slotProps={{ htmlInput: { min: 1, max: 20, step: 1 } }}
        onChange={e => setSettings({ ...settings, maxKb: Number(e.target.value) * 1024 })} />
      <Stack direction="row" flexWrap="wrap">
        {['png', 'jpeg', 'webp', 'heic', 'pdf', 'svg'].map(format => <FormControlLabel key={format} label={format.toUpperCase()}
          control={<Checkbox checked={settings.formats.includes(format)} onChange={e => setSettings({ ...settings,
            formats: e.target.checked ? [...settings.formats, format] : settings.formats.filter(f => f !== format) })} />} />)}
      </Stack>
      <Button variant="outlined" disabled={!settings.formats.length || settings.maxKb < 1024 || settings.maxKb > 20480}
        onClick={() => apiClient<Catalog>(url, { requiresAuth: true, method: 'PUT',
          body: JSON.stringify({ formats: settings.formats, maxKb: settings.maxKb }) })
          .then(setSettings).then(() => setResult(panelText("onClick"))).catch(() => setResult(panelText("onClick2")))}>{panelText("button")}</Button>
    </Stack>}
    {result && <Typography role="status">{result}</Typography>}
  </Paper>;
}

function DraftPreview({ tool }: { tool: Tool }) {
  const panelText = useTranslations("panel.editorTools");
  const [url, setUrl] = useState('');
  const [error, setError] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let objectUrl: string | undefined;
    fetch(api + endpoint + '/' + tool.id + '/preview', {
      headers: { Authorization: 'Bearer ' + authService.getToken() },
      signal: controller.signal, cache: 'no-store',
    }).then(response => {
      if (!response.ok) throw new Error();
      return response.blob();
    }).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setUrl(objectUrl);
    }).catch(() => { if (!controller.signal.aborted) setError(true); });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [tool.id]);
  if (error) return <Alert severity="error">{panelText("alert")}</Alert>;
  if (!url) return <Typography role="status">{panelText("typography4")}</Typography>;
  if (tool.kind === 'graphic') return <Box component="img" src={url} alt={tool.fa} sx={{ maxWidth: 120, maxHeight: 120 }} />;
  return <>
    <style>{'@font-face{font-family:draft' + tool.id + ';src:url("' + url + '")}'}</style>
    <Typography sx={{ fontFamily: 'draft' + tool.id, fontSize: 24 }}>{tool.fa} {tool.en}</Typography>
  </>;
}

export default function EditorTools() {
  const panelText = useTranslations("panel.editorTools");
  const { user, loading } = useAuth();
  const allowed = hasPermission(user?.permissions, 'catalog.products.update');
  const [kind, setKind] = useState<Tool['kind']>('text');
  const [name, setName] = useState('');
  const [en, setEn] = useState('');
  const [icon, setIcon] = useState('heart');
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState<number>();
  const [tools, setTools] = useState<Tool[]>([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!allowed) return;
    const controller = new AbortController();
    apiClient<Tool[]>(endpoint, { requiresAuth: true, signal: controller.signal, cache: 'no-store' }).then(setTools)
      .catch(() => { if (!controller.signal.aborted) setError(panelText("editorTools")); });
    return () => controller.abort();
  }, [allowed, reload]);
  useEffect(() => {
    if (!file) { setUrl(''); return; }
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  async function submit(body: FormData, draftId?: number) {
    setBusy(true);
    setError('');
    try {
      await apiClient(endpoint + (draftId ? '/' + draftId + '/publish' : ''), { method: 'POST', body, requiresAuth: true });
      setReload(n => n + 1);
      setName('');
      setEn('');
      setFile(undefined);
    } catch (reason) {
      setError(reason instanceof ApiError ? Object.values(reason.errors ?? {}).flat()[0] || reason.message : panelText("onClick2"));
    } finally { setBusy(false); }
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = new FormData(e.currentTarget);
    body.set('kind', kind);
    body.set('published', (e.nativeEvent as SubmitEvent).submitter?.getAttribute('value') ?? '0');
    void submit(body);
  }
  if (loading) return null;
  if (!allowed) return <Alert severity="warning">{panelText("forbidden")}</Alert>;
  return <Stack gap={2}>
    <PrintSettings />
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack component="form" gap={2} onSubmit={save} key={reload}>
        <TextField select label={panelText("label2")} value={kind} onChange={e => { setKind(e.target.value as Tool['kind']); setFile(undefined); }}>
          {Object.entries(labels).map(([key, title]) => <MenuItem key={key} value={key}>{title}</MenuItem>)}
        </TextField>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          <TextField required name="fa" fullWidth label={panelText("label3")} value={name} onChange={e => setName(e.target.value)} />
          <TextField name="en" fullWidth label={panelText("label4")} helperText={!en && panelText("helperText")} value={en} onChange={e => setEn(e.target.value)} />
        </Stack>
        {(kind === 'font' || kind === 'graphic') && <input key={kind} required type="file" name="file"
          accept={kind === 'font' ? '.woff2' : 'image/png,image/webp,image/jpeg'} onChange={e => setFile(e.target.files?.[0])} />}
        {kind === 'font' && <>
          <TextField required name="license" label={panelText("label5")} />
          <FormControlLabel control={<Checkbox required name="commercial" value="1" />} label={panelText("label6")} />
          <FormControlLabel control={<Checkbox name="popular" value="1" />} label={panelText("label7")} />
        </>}
        {kind === 'graphic' && <>
          <TextField select name="category" label={panelText("label8")} defaultValue="birthday">
            {Object.entries(groups).map(([key, title]) => <MenuItem value={key} key={key}>{title}</MenuItem>)}
          </TextField>
          <TextField name="keywords" label={panelText("label9")} />
        </>}
        {kind === 'template' && <TextField select name="icon" label={panelText("label10")} value={icon} onChange={e => setIcon(e.target.value)}>
          {['heart', 'star', 'flower', 'cat', 'cake', 'sun'].map(k => <MenuItem value={k} key={k}>{symbols[k]}</MenuItem>)}
        </TextField>}
        {(kind === 'text' || kind === 'template') && <TextField type="number" label={panelText("label11")} name="arc" defaultValue={0} slotProps={{ htmlInput: { min: -180, max: 180 } }} />}
        <Typography variant="subtitle2">{panelText("typography5")}</Typography>
        {kind === 'font' && url && <style>{'@font-face{font-family:preview;src:url("' + url + '")}'}</style>}
        {kind === 'graphic' && url && <Box component="img" src={url} alt={name} sx={{ maxWidth: 120, maxHeight: 120 }} />}
        <Typography sx={{ fontFamily: kind === 'font' ? 'preview' : undefined, fontSize: 24 }}>
          {kind === 'template' && symbols[icon]} {name} {en}
        </Typography>
        {error && <Alert severity="error">{error}</Alert>}
        <Stack direction="row" gap={1}>
          <Button type="submit" value="0" disabled={busy}>{panelText("button2")}</Button>
          <Button type="submit" value="1" variant="contained" disabled={busy}>{panelText("button3")}</Button>
        </Stack>
      </Stack>
    </Paper>
    {tools.map(tool => <Paper key={tool.id} variant="outlined" sx={{ p: 2 }}>
      <Typography>{labels[tool.kind]} · {tool.fa} · {tool.en || panelText("helperText")} · {tool.published ? panelText("typography6") : panelText("typography7")}</Typography>
      {tool.license && <Typography>{tool.license}</Typography>}
      {tool.kind === 'graphic' && tool.published && <Box component="img" src={api + tool.asset} alt={tool.fa} sx={{ width: 80 }} />}
      {tool.kind === 'template' && tool.icon && <Typography>{symbols[tool.icon]} {tool.fa} {tool.en}</Typography>}
      {!tool.published && tool.asset && <Button onClick={() => setPreview(preview === tool.id ? undefined : tool.id)}>
        {preview === tool.id ? panelText("button4") : panelText("typography5")}
      </Button>}
      {!tool.published && preview === tool.id && <DraftPreview key={tool.id} tool={tool} />}
      {!tool.published && <Button disabled={busy} onClick={() => submit(new FormData(), tool.id)}>{panelText("button3")}</Button>}
    </Paper>)}
  </Stack>;
}
