'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Box, Button, LinearProgress, MenuItem, Paper, Stack, Tab, Tabs, TextField, Typography } from '@mui/material';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import { PanelFeedback, PanelPagination } from '@/components/panel/PanelList';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import type { AdminLanguage } from '@/services/catalogAdminService';
import type { Paged } from '@/services/designerWorkflowService';
import { designerTaxonomyService, type TaxonomyService, type TaxonomyOwnerSearch, type TaxonomyDesigner, type TaxonomyDetail, type TaxonomyEntry, type TaxonomyKind } from '@/services/taxonomyService';
import TaxonomyEditor from './TaxonomyEditor';
import TaxonomyLookup from './TaxonomyLookup';

const both: TaxonomyKind[] = ['collections', 'tags'];

/** Where a published collection stands against its own start and end. */
function timing(entry: { starts_at?: string | null; ends_at?: string | null }) {
  if (entry.ends_at && new Date(entry.ends_at) <= new Date()) return 'ended_state';
  return entry.starts_at && new Date(entry.starts_at) > new Date() ? 'scheduled_state' : 'published_state';
}

export default function TaxonomyManager({ service = designerTaxonomyService, loadDesigners, types = both, tools }: {
  service?: TaxonomyService;
  loadDesigners?: TaxonomyOwnerSearch;
  types?: TaxonomyKind[];
  tools?: (reload: () => void) => ReactNode;
}) {
  const admin = !!loadDesigners;
  const t = useTranslations('taxonomyPanel');
  const studio = useTranslations('designer');
  const uiLocale = useLocale();
  const direction = uiLocale === 'fa' ? 'rtl' : 'ltr';
  const format = useFormatter();
  const { user, loading } = useAuth();
  const allowed = !admin || hasPermission(user?.permissions, 'catalog.taxonomies.view');
  const [type, setType] = useState<TaxonomyKind>(types[0]);
  const [quota, setQuota] = useState<{ limit: number; active: number }>();
  const title = types.length > 1 ? t('heading') : t(types[0] === 'tags' ? 'tagsHeading' : 'collections');
  const path = types[0] === 'tags' ? '/studio/taxonomies/' : '/studio/collections/';
  const [locale, setLocale] = useState('');
  const [languages, setLanguages] = useState<AdminLanguage[]>([]);
  const [query, setQuery] = useState('');
  const [state, setState] = useState('');
  const [page, setPage] = useState(1);
  const [owner, setOwner] = useState<TaxonomyDesigner | 'admin' | null>(null);
  const [result, setResult] = useState<Paged<TaxonomyEntry>>();
  const [editor, setEditor] = useState<TaxonomyDetail | 'new'>();
  const [opening, setOpening] = useState(false);
  const [notice, setNotice] = useState<'saved' | 'deleted'>();
  const [error, setError] = useState(false);
  const [revision, setRevision] = useState(0);
  const heading = (label: string, editing = false) => admin
    ? <Typography component="h1" variant="h4">{label}</Typography>
    : <PanelBreadcrumb title={label} heading="h1" items={[
      { href: "/studio/", label: studio("dashboard"), home: true },
      ...(editing ? [{ href: path, label: title }] : []),
      { label },
    ]} />;

  useEffect(() => {
    if (admin || type !== 'collections') return;
    service.limit().then(({ data }) => setQuota(data)).catch(() => setQuota(undefined));
  }, [admin, revision, service, type]);

  useEffect(() => {
    if (!allowed) return;
    const abort = new AbortController();
    service.languages(abort.signal).then(data => {
      if (abort.signal.aborted) return;
      setLanguages(data);
      setLocale(current => data.some(row => row.code === current) ? current : data.find(row => row.is_default)?.code ?? data[0]?.code ?? '');
      if (!data.length) setError(true);
    }).catch(() => { if (!abort.signal.aborted) setError(true); });
    return () => abort.abort();
  }, [allowed, revision, service]);

  useEffect(() => {
    if (!locale || !allowed) return;
    const abort = new AbortController();
    const params = new URLSearchParams({ locale, page: String(page), q: query });
    if (owner) params.set('designer_id', owner === 'admin' ? '0' : String(owner.id));
    if (state) params.set('status', state);
    setResult(undefined);
    setError(false);
    const timer = setTimeout(() => {
      service.list(type, params, abort.signal)
        .then(data => {
          if (abort.signal.aborted) return;
          if (page > data.last_page) setPage(data.last_page);
          else setResult(data);
        })
        .catch(() => { if (!abort.signal.aborted) setError(true); });
    }, 250);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [allowed, locale, owner, page, query, revision, service, state, type]);

  async function open(id: number) {
    setOpening(true);
    setError(false);
    setNotice(undefined);
    try {
      setEditor((await service.detail(type, id, locale)).data);
    } catch {
      setError(true);
    } finally {
      setOpening(false);
    }
  }

  if (admin && loading) return <LinearProgress aria-label={t('loading')} />;
  if (!allowed) return <Alert severity="error">{t('forbidden')}</Alert>;
  if (editor) return <Stack dir={direction} spacing={2} lang={uiLocale}>
    {heading(t(type), true)}
    <TaxonomyEditor service={service} loadDesigners={loadDesigners} type={type} languages={languages} locale={locale} permissions={user?.permissions}
      initial={editor === 'new' ? undefined : editor} close={() => setEditor(undefined)} complete={value => {
        setEditor(undefined); setNotice(value); setRevision(current => current + 1);
      }} />
  </Stack>;

  const language = languages.find(row => row.code === locale);
  const date = (value: string) => format.dateTime(new Date(value), { dateStyle: 'medium' });
  return <Stack dir={direction} spacing={2} lang={uiLocale} aria-busy={opening || (!result && !error)}>
    {heading(title)}
    {!admin && type === 'collections' && quota && <Typography variant="body2">{t('quota', {
      active: quota.active, limit: quota.limit,
    })}</Typography>}
    {tools && type === 'collections' && tools(() => setRevision(value => value + 1))}
    {notice && <Alert severity="success">{t(notice)}</Alert>}
    <PanelFeedback error={error ? t('error') : undefined} retry={{ label: t('retry'), run: () => setRevision(value => value + 1) }} />
    {types.length > 1 && <Tabs value={type} aria-label={t('heading')} onChange={(_, value: TaxonomyKind) => {
      setType(value); setOwner(null); setPage(1); setNotice(undefined);
    }}>
      <Tab value="collections" label={t('collections')} disabled={opening} />
      <Tab value="tags" label={t('tags')} disabled={opening} />
    </Tabs>}
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
      <TextField id="taxonomy-search" label={t('search')} value={query} disabled={opening}
        onChange={event => { setQuery(event.target.value); setPage(1); }} />
      <TextField id="taxonomy-filter" select label={t('state')} value={state} disabled={opening} sx={{ minWidth: 140 }}
        onChange={event => { setState(event.target.value); setPage(1); }}>
        <MenuItem value="">{t('all')}</MenuItem>
        {(['active', 'inactive', 'blocked'] as const).map(value => <MenuItem key={value} value={value}>{t(value)}</MenuItem>)}
      </TextField>
      {language && <TextField id="taxonomy-language" select label={t('languages')} value={locale} disabled={opening} sx={{ minWidth: 140 }}
        onChange={event => { setLocale(event.target.value); setPage(1); }}>
        {languages.map(row => <MenuItem key={row.code} value={row.code}>{row.name}</MenuItem>)}
      </TextField>}
      {language && (!admin || hasPermission(user?.permissions, 'catalog.taxonomies.create')) &&
        <Button variant="contained" disabled={opening} onClick={() => { setNotice(undefined); setEditor('new'); }}>{t('add')}</Button>}
    </Stack>
    {loadDesigners && <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={1}>
      <Typography>{t('designer')} · {owner ? owner === 'admin' ? t('admin') : `${owner.first_name} ${owner.last_name}` : t('all')}</Typography>
      <TaxonomyLookup label={t('designerSearch')} load={loadDesigners} name={row => `${row.first_name} ${row.last_name}`}
        disabled={opening} onSelect={row => { setOwner(row); setPage(1); }} />
      <Stack direction="row" gap={1}>
        <Button disabled={opening || !owner} onClick={() => { setOwner(null); setPage(1); }}>{t('all')}</Button>
        {type === 'collections' && <Button disabled={opening || owner === 'admin'} onClick={() => { setOwner('admin'); setPage(1); }}>{t('admin')}</Button>}
      </Stack>
    </Stack></Paper>}
    {(opening || (!result && !error)) && <LinearProgress aria-label={t('loading')} />}
    {result && result.data.length === 0 && <Typography>{t('empty')}</Typography>}
    {result?.data.map(entry => {
      const name = entry.translations[locale]?.name || entry.translations.fa?.name || entry.proposal?.names.fa || `#${entry.id}`;
      return <Paper variant="outlined" key={entry.id} sx={{ p: 2 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} justifyContent="space-between">
          {type === 'collections' && entry.image_url && <Box component="img" src={entry.image_url} alt=""
            sx={{ width: { xs: '100%', sm: 120 }, height: 90, objectFit: 'cover', flex: 'none' }} />}
          <Stack spacing={0.5} sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
            <Typography component="h2" variant="subtitle1">{name}</Typography>
            <Typography variant="body2">{t(entry.is_blocked ? 'blocked' : entry.is_active ? 'active' : 'inactive')} · {t(type !== 'collections'
              ? entry.translations[locale]?.status ?? 'draft'
              : entry.review_status ? `${entry.review_status}_state` as const : !entry.published_at ? 'unpublished_state' : timing(entry))}
              {type === 'collections' && !entry.translations[locale]?.name && ` · ${t('untranslated')}`}
              {type === 'collections' && ` · ${t('views', { count: entry.views ?? 0 })}`}</Typography>
            {admin && <Typography variant="body2">{entry.designer ? `${entry.designer.first_name} ${entry.designer.last_name}` : t('admin')}</Typography>}
            <Typography variant="body2">{t('members', { total: format.number(entry.products_count), visible: format.number(entry.public_count), language: language?.name ?? locale })}</Typography>
            <Typography variant="caption">{t('dates', { created: date(entry.created_at), updated: date(entry.updated_at) })}</Typography>
          </Stack>
          <Button onClick={() => void open(entry.id)} disabled={opening}>{t('edit')}</Button>
        </Stack>
      </Paper>;
    })}
    {result && <PanelPagination page={page} count={result.last_page} onPage={setPage} />}
  </Stack>;
}
