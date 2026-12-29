'use client';

import { useState, useEffect, useCallback } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogTitle, IconButton, LinearProgress, Stack, TextField, Typography } from '@mui/material';
import { DeleteOutline } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/routing';
import { ApiError } from '@/lib/api-client';
import { useAuth } from '@/contexts/AuthContext';
import { fileUrl, request, type Project } from './projects';
import { studioSet } from './library';
import PrivateProducts from '@/components/website/design/PrivateProducts';

function Thumbnail({ project }: { project: Project }) {
  const [url, setUrl] = useState('');
  const hash = project.snapshot?.items.flatMap(item => item.pages.flat())[0]?.asset;
  useEffect(() => {
    if (!hash) return;
    let active = true;
    let src = '';
    fileUrl(project.id, hash).then(value => {
      src = value;
      if (active) setUrl(value);
      else URL.revokeObjectURL(value);
    }).catch(() => setUrl(''));
    return () => { active = false; if (src) URL.revokeObjectURL(src); };
  }, [project.id, hash]);
  return <Box sx={{ width: 92, height: 92, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)' }}>
    {url && <Box component="img" src={url} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
  </Box>;
}

export default function Gallery({ projects, setProjects, embedded = false }: {
  projects: Project[]; setProjects: (projects: Project[]) => void; embedded?: boolean;
}) {
  const t = useTranslations('common.editor');
  const offer = useTranslations('studio');
  const { user } = useAuth();
  const locale = useLocale();
  const studio = useTranslations('common.website.home.studio');
  const [samples, setSamples] = useState<Record<string, string>>({});
  useEffect(() => {
    studioSet(locale, key => studio(key)).then(set => setSamples(Object.fromEntries(set.products.map(item => [item.id, item.name]))));
  }, [locale, studio]);
  const [target, setTarget] = useState<Project>();
  const [rename, setRename] = useState<Project>();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 60000);
    return () => clearInterval(clock);
  }, []);
  const date = (value: string) => new Date(value.replace(' ', 'T') + 'Z');
  async function change(p: Project, action: 'rename' | 'copy' | 'delete') {
    setFailed(false);
    setBusy(true);
    try {
      const path = '/' + p.id;
      if (action === 'delete') {
        await request(path, 'DELETE', { revision: p.revision });
        setProjects(projects.filter(item => item.id !== p.id));
      } else if (action === 'copy') {
        const copy = await request<Project>(path + '/copy', 'POST');
        setProjects([copy, ...projects]);
      } else {
        const renamed = await request<Project>(path, 'PATCH', { name: p.name, revision: p.revision });
        setProjects(projects.map(item => item.id === p.id ? renamed : item));
      }
      setRename(undefined);
      setTarget(undefined);
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return <Stack gap={2}>
    <Typography variant="h5">{t('drafts')} · {projects.length}/5</Typography>
    {failed && <Alert severity="error">{t('error')}</Alert>}
    {projects.length >= 5 && <Alert severity="warning">{t('capacity')}</Alert>}
    {!embedded && <Button component={Link} href="/editor/" variant="contained" disabled={projects.length >= 5}>{t('new')}</Button>}
    {projects.map(p => <Stack key={p.id} gap={1} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', p: 2 }}>
      <Stack direction="row" gap={1.5} alignItems="center">
        <Thumbnail project={p} />
        <Stack sx={{ minWidth: 0, flex: 1 }}>
          <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{p.name}</Typography>
          <Typography variant="body2">{p.snapshot?.items.map(i => i.sample ? samples[i.sample] ?? i.sample : i.name).join(' · ')}</Typography>
          <Typography variant="caption">{date(p.updated).toLocaleString(locale)}</Typography>
          <Typography variant="caption">{t('remaining', { hours: Math.max(0, Math.ceil((date(p.expires).getTime() - now) / 3600000)) })}</Typography>
        </Stack>
      </Stack>
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <Button component={Link} href={'/editor/?project=' + p.id} variant="contained">{t('continue')}</Button>
        {!embedded && user?.can_sell && p.snapshot?.items.some(item => item.pages.some(page => page.length)) &&
          <Button component={Link} href={'/studio/designs/new/?project=' + p.id}>{offer('offer')}</Button>}
        <Button disabled={busy || projects.length >= 5} onClick={() => change(p, 'copy')}>{t('copy')}</Button>
        <Button onClick={() => setRename(p)}>{t('rename')}</Button>
        <IconButton aria-label={t('remove')} onClick={() => setTarget(p)}><DeleteOutline /></IconButton>
      </Stack>
    </Stack>)}
    <Dialog open={!!target || !!rename} onClose={() => { setTarget(undefined); setRename(undefined); }}>
      <DialogTitle>{t(target ? 'deleteDraft' : 'rename')}</DialogTitle>
      {rename && <Box sx={{ px: 3 }}><TextField value={rename.name} onChange={e => setRename({ ...rename, name: e.target.value })} /></Box>}
      <DialogActions>
        <Button onClick={() => { setTarget(undefined); setRename(undefined); }}>{t('cancel')}</Button>
        <Button disabled={busy || !!rename && !rename.name.trim()} onClick={() => {
          if (target) void change(target, 'delete');
          else if (rename) void change(rename, 'rename');
        }}>{t('apply')}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

/** Designs that went to the cart stay here; a change starts a new copy. */
function KeptDesigns() {
  const t = useTranslations('common.shoppingCart');
  const editor = useTranslations('common.editor');
  const router = useRouter();
  const [designs, setDesigns] = useState<Project[]>();
  const [target, setTarget] = useState<Project>();
  const [busy, setBusy] = useState(false);
  /** `id` names the design the message is about, so it shows beside the pressed button. */
  const [problem, setProblem] = useState<{ key: string; id?: string }>();
  const load = useCallback(() => {
    setProblem(undefined);
    request<Project[]>('?kept=1').then(setDesigns).catch(() => setProblem({ key: 'loadDesigns' }));
  }, []);
  useEffect(load, [load]);

  async function copy(project: Project) {
    setBusy(true);
    setProblem(undefined);
    try {
      const made = await request<Project>('/' + project.id + '/copy', 'POST');
      router.push('/editor/?project=' + made.id);
    } catch (error) {
      setProblem({ id: project.id, key: error instanceof ApiError && error.code === 'capacity' ? 'capacity' : 'saveError' });
      setBusy(false);
    }
  }
  async function remove(project: Project) {
    setBusy(true);
    setProblem(undefined);
    try {
      await request('/' + project.id, 'DELETE', { revision: project.revision });
      setDesigns(designs?.filter(item => item.id !== project.id));
    } catch (error) {
      setProblem({ id: project.id, key: error instanceof ApiError && error.code === 'in_cart' ? 'inCartDesign'
        : error instanceof ApiError && error.code === 'in_order' ? 'inOrderDesign' : 'saveError' });
    } finally {
      setTarget(undefined);
      setBusy(false);
    }
  }

  return <Stack gap={2}>
    <Typography variant="h5">{t('myDesigns')}</Typography>
    {problem?.key === 'loadDesigns' && <Alert severity="error" action={<Button variant="text" onClick={load}>{t('retry')}</Button>}>{t(problem.key)}</Alert>}
    {!designs && !problem && <LinearProgress />}
    {designs?.length === 0 && <Typography variant="body2">{t('noDesigns')}</Typography>}
    {designs?.map(p => <Stack key={p.id} gap={1} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-lg)', p: 2 }}>
      <Stack direction="row" gap={1.5} alignItems="center">
        <Thumbnail project={p} />
        <Stack sx={{ minWidth: 0, flex: 1 }}>
          <Typography fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{p.name}</Typography>
          <Typography variant="body2">{p.snapshot?.items.map(item => item.name).join(' · ')}</Typography>
        </Stack>
      </Stack>
      {problem?.id === p.id && <Alert severity={problem.key === 'saveError' ? 'error' : 'warning'} onClose={() => setProblem(undefined)}>{t(problem.key)}</Alert>}
      <Stack direction="row" flexWrap="wrap" gap={1}>
        <Button variant="outlined" disabled={busy} onClick={() => void copy(p)}>{t('newCopy')}</Button>
        <IconButton aria-label={editor('remove')} onClick={() => setTarget(p)}><DeleteOutline /></IconButton>
      </Stack>
    </Stack>)}
    <Dialog open={!!target} onClose={() => setTarget(undefined)}>
      <DialogTitle>{t('deleteDesign')}</DialogTitle>
      <DialogActions>
        <Button variant="text" onClick={() => setTarget(undefined)}>{t('cancel')}</Button>
        <Button variant="contained" disabled={busy} onClick={() => void remove(target!)}>{editor('apply')}</Button>
      </DialogActions>
    </Dialog>
  </Stack>;
}

export function AccountGallery() {
  const t = useTranslations('common.editor');
  const [projects, setProjects] = useState<Project[]>();
  const [failed, setFailed] = useState(false);
  useEffect(() => { request<Project[]>().then(setProjects).catch(() => setFailed(true)); }, []);
  return <Stack gap={4}>
    {failed ? <Alert severity="error">{t('error')}</Alert>
      : projects ? <Gallery projects={projects} setProjects={setProjects} /> : <LinearProgress />}
    <KeptDesigns />
    <PrivateProducts />
  </Stack>;
}
