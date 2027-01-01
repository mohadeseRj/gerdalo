'use client';
import { submitOnce } from "@/lib/submit-once";

import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Snackbar, Stack, Switch, Tab, Tabs, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField } from '@mui/material';
import EditOutlined from '@mui/icons-material/EditOutlined';
import AddOutlined from '@mui/icons-material/AddOutlined';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import {
  adminName, editableTranslations, firstErrorLocale, fromDateInput, localDateInput, publicationErrors, translationEdits,
} from '@/lib/catalog-publication-form';
import { catalogAdminService, type AdminCategory, type AdminLanguage, type CategoryPayload } from '@/services/catalogAdminService';
import CatalogTranslationsForm from './CatalogTranslationsForm';
import CategoryFilterEditor from './CategoryFilterEditor';
import RawMediaPicker from './raw/RawMediaPicker';
import CatalogAttributeLanguage from '@/components/catalog/CatalogAttributeLanguage';
import CatalogPublicationList, {
  addLanguageFilter, catalogApiMessage, emptyLanguageFilter, LanguageStates, PublicationCheckbox,
  translationApiErrors, type LanguageFilter, type Selection,
} from './CatalogPublicationList';
import { usePanelUnsaved } from '@/components/panel/usePanelUnsaved';

export default function CatalogCategoriesAdmin() {
  const panelText = useTranslations("panel.catalogCategoriesAdmin");
  const t = useTranslations('common.catalogAdmin');
  const attributes = useTranslations('common.catalogAttributes');
  const { user } = useAuth();
  const canCreate = hasPermission(user?.permissions, 'catalog.categories.create');
  const canUpdate = hasPermission(user?.permissions, 'catalog.categories.update');
  const canPublish = hasPermission(user?.permissions, 'catalog.categories.publish');
  const canCreateFilter = hasPermission(user?.permissions, 'catalog.filters.manage');
  const [items, setItems] = useState<AdminCategory[]>([]);
  const [picker, setPicker] = useState<'photo' | 'mockup' | 'sizes'>();
  const dragging = useRef<number | null>(null);
  const [languages, setLanguages] = useState<AdminLanguage[]>([]);
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<LanguageFilter>(emptyLanguageFilter);
  const [selection, setSelection] = useState<Selection>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const loadSequence = useRef(0);

  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<AdminCategory | null>(null);
  const [form, setForm] = useState<CategoryPayload>({ is_active: true, position: 0, translations: {} });
  const [initial, setInitial] = useState('');
  const [tab, setTab] = useState('fa');
  const [section, setSection] = useState<'details' | 'filters'>('details');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState('');
  const close = usePanelUnsaved(open && JSON.stringify(form) !== initial, () => setOpen(false));

  const load = async () => {
    const sequence = ++loadSequence.current;
    setLoading(true);
    setLoadError('');
    try {
      const query = new URLSearchParams({ page: String(page + 1), per_page: '20' });
      if (search.trim()) query.set('search', search.trim());
      addLanguageFilter(query, filter);
      const response = await catalogAdminService.categories(query);
      if (sequence !== loadSequence.current) return;
      setItems(response.categories.data);
      setTotal(response.categories.total);
      setLanguages(response.languages);
    } catch (error) {
      if (sequence === loadSequence.current) setLoadError(catalogApiMessage(error));
    } finally {
      if (sequence === loadSequence.current) setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, search ? 300 : 0);
    return () => { clearTimeout(timer); loadSequence.current++; };
  }, [page, search, filter]); // eslint-disable-line react-hooks/exhaustive-deps

  const start = (item?: AdminCategory) => {
    const codes = languages.map(language => language.code);
    const payload: CategoryPayload = {
      is_active: item?.is_active ?? true,
      position: item?.position ?? 0,
      parent_id: item?.parent_id ?? null,
      model_defaults: item?.model_defaults ?? {},
      published_at: item?.published_at ?? null,
      ...(item && { version: item.version }),
      translations: editableTranslations('category', codes, item?.translations),
    };
    setEditing(item ?? null);
    setForm(payload);
    setInitial(JSON.stringify(payload));
    setTab(codes.includes('fa') ? 'fa' : codes[0] ?? '');
    setSection('details');
    setErrors({});
    setSaveError('');
    setOpen(true);
  };

  const showErrors = (fields: Record<string, string>, message: string) => {
    setErrors(fields);
    setSaveError(message);
    const failed = firstErrorLocale(fields, languages.map(language => language.code));
    if (failed) { setSection('details'); setTab(failed); }
    if (Object.keys(fields).some(key => key.startsWith('filter_entries'))) setSection('filters');
  };

  const [runSubmit] = useState(submitOnce);
  const submit = async () => {
    if (editing?.is_active && !form.is_active && !window.confirm(panelText("submit") + editing.affected_products + panelText("submit2"))) return;
    const local = publicationErrors(form.translations, {});
    if (Object.keys(local).length) {
      showErrors(local, panelText("submit3"));
      return;
    }
    setSaving(true);
    setErrors({});
    setSaveError('');
    try {
      const payload = { ...form, model_defaults: { ...form.model_defaults,
        specs: form.model_defaults?.specs?.map(item => item.trim()).filter(Boolean) ?? [] } };
      if (editing) await catalogAdminService.updateCategory(editing.id, payload);
      else await catalogAdminService.createCategory(payload);
      setOpen(false);
      setStatus(t('saved'));
      await load();
    } catch (error) {
      showErrors(translationApiErrors(error), catalogApiMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (item: AdminCategory) => {
    if (item.is_active && !window.confirm(panelText("submit") + item.affected_products + panelText("submit2"))) return;
    setSaving(true);
    try {
      await catalogAdminService.updateCategory(item.id, {
        is_active: !item.is_active, position: item.position, version: item.version, translations: {},
      });
      setStatus(t('saved'));
      await load();
    } catch (error) {
      setLoadError(catalogApiMessage(error));
    } finally {
      setSaving(false);
    }
  };

  async function reorder(target: number) {
    const source = dragging.current;
    dragging.current = null;
    if (source === null || source === target || !canUpdate || saving) return;
    const rows = [...items];
    rows.splice(target, 0, ...rows.splice(source, 1));
    setSaving(true);
    try {
      await catalogAdminService.reorderCategories(rows);
      await load();
    } catch (error) {
      setLoadError(catalogApiMessage(error));
    } finally { setSaving(false); }
  }

  const columns = canPublish ? 6 : 5;
  return <Stack spacing={2}>
    <Paper sx={{ p: 2, borderRadius: 2 }}>
      <Stack spacing={2}>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} justifyContent="space-between">
          <TextField label={t('search')} value={search} onChange={event => { setSearch(event.target.value); setPage(0); }} size="small" />
          <Button variant="contained" startIcon={<AddOutlined />} onClick={() => start()} disabled={!canCreate || loading}>{t('newCategory')}</Button>
        </Stack>
        <CatalogPublicationList resource="categories" languages={languages} canPublish={canPublish}
          filter={filter} onFilter={value => { setFilter(value); setPage(0); }}
          selection={selection} onSelection={setSelection} reload={load} />
      </Stack>
    </Paper>
    {loadError && <Alert severity="error" action={<Button onClick={load}>{t('retry')}</Button>}>{loadError}</Alert>}
    <TableContainer component={Paper}>
      <Table aria-label={t('categories')}>
        <TableHead><TableRow>
          {canPublish && <TableCell padding="checkbox">{panelText("tableCell")}</TableCell>}
          <TableCell>{t('name')}</TableCell><TableCell>{panelText("tableCell2")}</TableCell><TableCell>{t('order')}</TableCell>
          <TableCell>{t('status')}</TableCell><TableCell>{t('actions')}</TableCell>
        </TableRow></TableHead>
        <TableBody>
          {loading && <TableRow><TableCell colSpan={columns} align="center"><CircularProgress aria-label={t('loading')} /></TableCell></TableRow>}
          {!loading && !items.length && <TableRow><TableCell colSpan={columns} align="center">{t('empty')}</TableCell></TableRow>}
          {!loading && items.map(item => {
            const name = adminName(item.translations) || t('missingTranslation');
            return <TableRow key={item.id} draggable={canUpdate && !saving && !search}
              onDragStart={() => { dragging.current = items.indexOf(item); }}
              onDragOver={event => event.preventDefault()} onDrop={() => reorder(items.indexOf(item))}>
              {canPublish && <TableCell padding="checkbox"><PublicationCheckbox item={item} name={name} selection={selection} onSelection={setSelection} /></TableCell>}
              <TableCell component="th" scope="row">{name}</TableCell>
              <TableCell><LanguageStates languages={languages} translations={item.translations} /></TableCell>
              <TableCell sx={{ cursor: 'grab' }}>{item.position}</TableCell>
              <TableCell><Chip size="small" color={item.is_active ? 'success' : 'default'} label={item.is_active ? t('active') : t('inactive')} /></TableCell>
              <TableCell>
                <IconButton aria-label={t('edit') + ' ' + name} onClick={() => start(item)} disabled={!canUpdate || saving}><EditOutlined /></IconButton>
                <Switch slotProps={{ input: { 'aria-label': t('toggleStatus') + ' ' + name } }}
                  checked={item.is_active} onChange={() => toggle(item)} disabled={!canUpdate || saving} />
              </TableCell>
            </TableRow>;
          })}
        </TableBody>
      </Table>
      <TablePagination component="div" count={total} page={page} onPageChange={(_, value) => setPage(value)}
        rowsPerPage={20} rowsPerPageOptions={[20]} labelRowsPerPage={panelText("labelRowsPerPage")} />
    </TableContainer>
    <Dialog open={open} onClose={() => !saving && close()} fullWidth maxWidth="lg" aria-labelledby="category-title">
      <DialogTitle id="category-title">{editing ? t('editCategory') : t('newCategory')}</DialogTitle>
      <DialogContent>
        {editing && <Tabs value={section} onChange={(_, value) => setSection(value)} aria-label={attributes('categoryTabs')}>
          <Tab value="details" id="category-details-tab" aria-controls="category-details-panel" label={attributes('details')} />
          <Tab value="filters" id="category-filters-tab" aria-controls="category-filters-panel" label={attributes('filters')} />
        </Tabs>}
        <Box hidden={section !== 'details'} role={editing ? 'tabpanel' : undefined} id="category-details-panel" aria-labelledby={editing ? 'category-details-tab' : undefined}>
        <CatalogTranslationsForm type="category" languages={languages} translations={form.translations}
          completeness={editing?.translation_completeness ?? {}} active={tab} onTab={setTab}
          onChange={(translations, locale, patch) => setForm(current => ({
            ...current, translations: locale && patch ? {
              ...current.translations, [locale]: translationEdits(current.translations[locale] ?? {}, patch),
            } : translations,
          }))}
          errors={errors} canPublish={canPublish} disabled={saving} />
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2 }}>
          <TextField label={t('order')} type="number" value={form.position} error={!!errors.position} helperText={errors.position}
            onChange={event => setForm(current => ({ ...current, position: Number(event.target.value) }))} />
          <TextField label={panelText("label")} type="datetime-local" value={localDateInput(form.published_at)}
            slotProps={{ inputLabel: { shrink: true } }} error={!!errors.published_at} helperText={errors.published_at}
            onChange={event => setForm(current => ({ ...current, published_at: fromDateInput(event.target.value) }))} />
          <FormControlLabel control={<Switch checked={form.is_active}
            onChange={event => setForm(current => ({ ...current, is_active: event.target.checked }))} />} label={panelText("label2")} />
        </Stack>
        {!form.is_active && <Alert severity="info" sx={{ mt: 2 }}>{panelText("alert")}</Alert>}
        <Stack gap={2} sx={{ mt: 2 }}>
          <TextField select label={panelText("label3")} value={form.parent_id ?? ''}
            onChange={event => setForm(current => ({ ...current, parent_id: Number(event.target.value) || null }))}>
            <MenuItem value="">{panelText("menuItem")}</MenuItem>
            {items.filter(item => item.id !== editing?.id).map(item =>
              <MenuItem key={item.id} value={item.id}>{adminName(item.translations)}</MenuItem>)}
          </TextField>
          <TextField type="number" label={panelText("label4")} value={form.model_defaults?.days ?? ''}
            onChange={event => setForm(current => ({ ...current, model_defaults: { ...current.model_defaults, days: event.target.value ? Number(event.target.value) : null } }))} />
          <TextField multiline label={panelText("label5")} value={form.model_defaults?.specs?.join('\n') ?? ''}
            onChange={event => setForm(current => ({ ...current, model_defaults: { ...current.model_defaults, specs: event.target.value.split('\n') } }))} />
          <TextField multiline label={panelText("label6")} value={form.model_defaults?.sizes ?? ''}
            onChange={event => setForm(current => ({ ...current, model_defaults: { ...current.model_defaults, sizes: event.target.value } }))} />
          <TextField multiline label={panelText("label7")} value={form.model_defaults?.notes ?? ''}
            onChange={event => setForm(current => ({ ...current, model_defaults: { ...current.model_defaults, notes: event.target.value } }))} />
          <Stack direction="row" gap={1}>
            <Button disabled={!hasPermission(user?.permissions, 'catalog.images.manage')} onClick={() => setPicker('photo')}>{panelText("button")} {form.model_defaults?.image_id}</Button>
            <Button disabled={!hasPermission(user?.permissions, 'catalog.images.manage')} onClick={() => setPicker('mockup')}>{panelText("button2")} {form.model_defaults?.guide_id}</Button>
            <Button disabled={!hasPermission(user?.permissions, 'catalog.images.manage')} onClick={() => setPicker('sizes')}>{panelText("button3")} {form.model_defaults?.size_image_id}</Button>
          </Stack>
        </Stack>
        </Box>
        {editing && section === 'filters' && <Box role="tabpanel" id="category-filters-panel" aria-labelledby="category-filters-tab">
          <CatalogAttributeLanguage>
            <CategoryFilterEditor key={editing.id} categoryId={editing.id} entries={form.filter_entries}
              canCreate={canCreateFilter} disabled={saving} onChange={filter_entries => setForm(current => ({ ...current, filter_entries }))} />
          </CatalogAttributeLanguage>
        </Box>}
        {saveError && <Alert severity="error" role="alert" sx={{ mt: 2 }}>
          {errors.translations || Object.entries(errors).find(([key]) => key.startsWith('filter_entries'))?.[1] || saveError}
        </Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={close} disabled={saving}>{t('cancel')}</Button>
        <Button variant="contained" onClick={() => runSubmit(submit)} disabled={saving}>{saving ? panelText("button4") : t('save')}</Button>
      </DialogActions>
    </Dialog>
    {picker && <RawMediaPicker kind={picker === 'mockup' ? 'mockup' : 'photo'} title={picker === 'photo' ? panelText("button") : picker === 'sizes' ? panelText("button3") : panelText("button2")} printLimit={20480}
      onClose={() => setPicker(undefined)} onPick={file => {
        setForm(current => ({ ...current, model_defaults: { ...current.model_defaults, [picker === 'photo' ? 'image_id' : picker === 'sizes' ? 'size_image_id' : 'guide_id']: file.id } }));
        setPicker(undefined);
      }} />}
    <Snackbar open={!!status} autoHideDuration={3500} onClose={() => setStatus('')}><Alert severity="success">{status}</Alert></Snackbar>
  </Stack>;
}
