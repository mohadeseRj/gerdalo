'use client';

import { useState, useEffect, useCallback } from 'react';
import { Alert, Box, Button, Dialog, DialogActions, DialogTitle, IconButton, LinearProgress, Stack, Tab, TextField, Typography } from '@mui/material';
import TabContext from '@mui/lab/TabContext';
import TabList from '@mui/lab/TabList';
import TabPanel from '@mui/lab/TabPanel';
import { useSearchParams } from 'next/navigation';
import { DeleteOutline } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { Link, useRouter } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { request, type Project } from './projects';
import { Thumbnail } from './Thumbnail';
import ReadyDesigns from '@/components/website/account/designs/ReadyDesigns';
import { studioSet } from './library';
import PrivateProducts from '@/components/website/design/PrivateProducts';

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
          <Button component={Link} href={'/studio/designs/selling/new/?project=' + p.id}>{offer('offer')}</Button>}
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

const tabs = ['drafts', 'ready', 'designer'] as const;

/** "My designs": unfinished, ready and made by a Gerdalu designer (F-316). */
export function AccountGallery() {
  const t = useTranslations('common.editor');
  const text = useTranslations('common.myDesigns');
  const router = useRouter();
  const asked = useSearchParams().get('tab');
  const tab = tabs.find(item => item === asked) ?? 'drafts';
  const [projects, setProjects] = useState<Project[]>();
  const [failed, setFailed] = useState(false);
  const load = useCallback(() => {
    setFailed(false);
    request<Project[]>().then(setProjects).catch(() => setFailed(true));
  }, []);
  useEffect(load, [load]);
  return <Stack gap={2}>
    <Typography component="h1" variant="h5" fontWeight={800}>{text('title')}</Typography>
    <TabContext value={tab}>
      <TabList variant="scrollable" allowScrollButtonsMobile aria-label={text('title')}
        onChange={(_, value: string) => router.replace('/studio/designs/?tab=' + value, { scroll: false })}>
        {tabs.map(value => <Tab key={value} value={value} label={text(`tabs.${value}`)} />)}
      </TabList>
      <TabPanel value="drafts" sx={{ px: 0 }}>
        {failed ? <Alert severity="error" action={<Button variant="text" onClick={load}>{t('retry')}</Button>}>{t('error')}</Alert>
          : projects ? <Gallery projects={projects} setProjects={setProjects} /> : <LinearProgress />}
      </TabPanel>
      <TabPanel value="ready" sx={{ px: 0 }}><ReadyDesigns /></TabPanel>
      <TabPanel value="designer" sx={{ px: 0 }}><PrivateProducts /></TabPanel>
    </TabContext>
  </Stack>;
}
