'use client';

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Checkbox, Chip, FormControlLabel,
  LinearProgress, MenuItem, Paper, Stack, Switch, Tab, Tabs, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import AddOutlined from '@mui/icons-material/AddOutlined';
import { Link, useRouter } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';
import { PageUrls } from '@/lib/pages';
import { hasPermission } from '@/lib/permissions';
import { productImageUrl } from '@/lib/product-format';
import { cleanRawOptions, combinationKey, rawCombinations } from '@/lib/raw-catalog-form';
import ProductAttributeFields, { useProductAttributeFields } from '@/components/catalog/ProductAttributeFields';
import { categoryAttributePath, scopedAttributes } from '@/services/catalogAttributesService';
import { rawCatalogService, type RawArea, type RawCombination, type RawDraft, type RawFile, type RawFormData, type RawMedia, type RawText } from '@/services/rawCatalogService';
import PrintFrame from './PrintFrame';
import PriceEditor, { editRates } from '../prices/PriceEditor';
import RawMediaPicker from './RawMediaPicker';
import { rawStatusLabels } from './RawCatalogList';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

const emptyDraft: RawDraft = {
  status: 'draft', category_id: '', product_type: null, translations: {}, color_keys: [], size_keys: [],
  options: [], combinations: [], media: [], print_areas: [], attributes: [],
};
const emptyArea: RawArea = { name: '', width_mm: 0, height_mm: 0, safe_margin_mm: 0, pixel_width: 0, pixel_height: 0, guide_media_id: null };
const base = PageUrls.WebsiteDashboard.CatalogRawProducts;
const emptyError = panelMessages.rawCatalogForm.emptyError;
const mediaUrl = (url: string) => productImageUrl(url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api');

function Card({ title, children }: { title: string; children: ReactNode }) {
  return <Paper variant="outlined" component="section" sx={{ p: { xs: 2, sm: 3 } }}>
    <Stack gap={2.25}>
      <Typography variant="h6" component="h2">{title}</Typography>
      {children}
    </Stack>
  </Paper>;
}

function FileSlot({ title, file, onPick, onClear, onDownload, disabled, error }: {
  title: string;
  file?: RawFile | null;
  onPick: () => void;
  onClear: () => void;
  onDownload?: (file: RawFile) => void;
  disabled?: boolean;
  error?: string;
}) {
  const panelText = useTranslations("panel.rawCatalogForm");
  return <Stack gap={0.75} sx={{ minWidth: 0, p: 1.25, border: '1px solid', borderColor: error ? 'error.main' : 'divider', borderRadius: 1.5 }}>
    <Typography variant="body2" fontWeight={600}>{title}</Typography>
    {file && <Stack direction="row" gap={1} alignItems="center" sx={{ minWidth: 0 }}>
      {file.url && <Box component="img" src={mediaUrl(file.url)} alt="" sx={{ width: 52, height: 52, flexShrink: 0, objectFit: 'cover', borderRadius: 0.75 }} />}
      <Typography variant="caption" noWrap dir="auto">{file.name}</Typography>
    </Stack>}
    <Stack direction="row" gap={0.5} flexWrap="wrap">
      <Button size="small" variant={file ? 'text' : 'outlined'} disabled={disabled} onClick={onPick} aria-label={(file ? panelText("arialabel") : panelText("arialabel2")) + title}>
        {file ? panelText("button") : panelText("button2")}
      </Button>
      {file && <Button size="small" color="error" disabled={disabled} onClick={onClear} aria-label={panelText("arialabel3") + title}>{panelText("button3")}</Button>}
      {file && !file.url && onDownload && <Button size="small" onClick={() => onDownload(file)} aria-label={panelText("arialabel4") + title}>{panelText("button4")}</Button>}
    </Stack>
    {error && <Typography variant="caption" color="error">{error}</Typography>}
  </Stack>;
}

type Picker = { kind: RawMedia['kind']; title: string; accept: (file: RawFile) => void };
type Errors = Record<string, string[]>;
type Bulk = { price: string; stock: string; active: '' | 'yes' | 'no' };

export default function RawCatalogForm({ id }: { id: number | null }) {
  const panelText = useTranslations("panel.rawCatalogForm");
  const { user } = useAuth();
  const router = useRouter();
  const [data, setData] = useState<RawFormData>();
  const [draft, setDraft] = useState<RawDraft>(emptyDraft);
  const [step, setStep] = useState(0);
  const [baseModel, setBaseModel] = useState('');
  const [autoSave, setAutoSave] = useState('');
  const [language, setLanguage] = useState('fa');
  const [picker, setPicker] = useState<Picker | null>(null);
  const [bulk, setBulk] = useState<Bulk>({ price: '', stock: '', active: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [notice, setNotice] = useState('');
  const [failure, setFailure] = useState('');
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const baseline = useRef('');
  const storageAvailable = useRef(true);
  const draftKey = user ? 'gerdalo.rawCatalog.' + user.id + '.' + (id ?? 'new') : null;
  const canEdit = hasPermission(user?.permissions, id ? 'catalog.products.update' : 'catalog.products.create');
  const canPublish = hasPermission(user?.permissions, 'catalog.products.publish');
  const canMedia = hasPermission(user?.permissions, 'catalog.images.manage');
  const canVariants = hasPermission(user?.permissions, 'catalog.variants.manage');
  const canStock = hasPermission(user?.permissions, 'catalog.inventory.adjust');
  const canDownload = hasPermission(user?.permissions, 'catalog.images.view');
  const attributes = useProductAttributeFields(data && draft.category_id ? categoryAttributePath(draft.category_id) : null);

  useEffect(() => {
    if (!draftKey) return;
    const controller = new AbortController();
    setLoadError(false);
    rawCatalogService.form(id, controller.signal).then(result => {
      if (controller.signal.aborted) return;
      const loaded = result.item ?? { ...emptyDraft, category_id: result.categories.length === 1 ? result.categories[0].id : '' };
      baseline.current = JSON.stringify(loaded);
      let restored: RawDraft | null = null;
      try {
        restored = JSON.parse(localStorage.getItem(draftKey) ?? 'null') as RawDraft | null;
      } catch {
        storageAvailable.current = false;
      }
      restored ??= result.draft ?? null;
      if (restored && restored.version === loaded.version) {
        setDraft(restored);
        setNotice(panelText("rawCatalogForm"));
      } else {
        setDraft(loaded);
      }
      setLanguage(result.languages.find(item => item.code === 'fa')?.code ?? result.languages[0]?.code ?? 'fa');
      setData(result);
    }).catch(() => { if (!controller.signal.aborted) setLoadError(true); });
    return () => controller.abort();
  }, [id, draftKey, attempt]);

  useEffect(() => {
    if (!data || !draftKey || !canEdit || !storageAvailable.current) return;
    const serialized = JSON.stringify(draft);
    if (serialized === baseline.current) return;
    try {
      localStorage.setItem(draftKey, serialized);
    } catch {
      storageAvailable.current = false;
    }
  }, [data, draft, draftKey, canEdit]);

  useEffect(() => {
    if (!data || !canEdit || saving || JSON.stringify(draft) === baseline.current) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      rawCatalogService.draft(id, draft, controller.signal).then(() => setAutoSave(panelText("timer")))
        .catch(() => { if (!controller.signal.aborted) setAutoSave(panelText("timer2")); });
    }, 850);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [data, draft, id, canEdit, saving]);

  const rates = useMemo(() => editRates(draft.price_table), [draft.price_table]);
  if (loadError) return <Alert severity="error" action={<Button onClick={() => setAttempt(value => value + 1)}>{panelText("retry")}</Button>}>{panelText("alert")}</Alert>;
  if (!data) return <LinearProgress aria-label={panelText("arialabel5")} />;

  const { rows, total } = rawCombinations(draft);
  const disabled = !canEdit || saving;
  const text = draft.translations[language] ?? {};
  const direction = data.languages.find(item => item.code === language)?.direction ?? 'rtl';
  const feedback = (field: string) => errors[field]?.[0];
  const invalid = (field: string, help?: string) => ({ error: Boolean(feedback(field)), helperText: feedback(field) ?? help });
  const updateText = (key: keyof RawText, value: string) => setDraft(current => ({
    ...current, translations: { ...current.translations, [language]: { ...current.translations[language], [key]: value } },
  }));
  const switchKey = (field: 'color_keys' | 'size_keys', key: string, selected: boolean) => setDraft(current => ({
    ...current, [field]: data.choices[field === 'color_keys' ? 'color' : 'size'].map(choice => choice.key)
      .filter(value => value === key ? selected : current[field].includes(value)),
  }));
  const changeOption = (index: number, patch: Partial<RawDraft['options'][number]>) => setDraft(current => ({
    ...current, options: current.options.map((option, i) => i === index ? { ...option, ...patch } : option),
  }));
  const changeArea = (index: number, patch: Partial<RawArea>) => setDraft(current => ({
    ...current, print_areas: current.print_areas.map((area, i) => i === index ? { ...area, ...patch } : area),
  }));
  const combinationPrice = (row: RawCombination) => rates.production[0].amount + (rates.additions[combinationKey(row)] ?? 0);
  const changeRow = (row: RawCombination, patch: Partial<RawCombination>) => setDraft(current => ({
    ...(patch.price_toman !== undefined && rates.rate !== null ? {
      prices: undefined, price_ready: false, price_table: {
        ...rates, additions: { ...rates.additions, [combinationKey(row)]: patch.price_toman - rates.production[0].amount },
      },
    } : {}),
    ...current, combinations: [...current.combinations.filter(other => combinationKey(other) !== combinationKey(row)), { ...row, ...patch }],
  }));

  const defaults = data.categories.find(item => item.id === draft.category_id)?.model_defaults;
  const missing = [
    !draft.category_id && panelText("missing"),
    !Object.values(draft.translations).some(item => item.name?.trim() && item.description?.trim()) && panelText("missing2"),
    !draft.media.some(item => item.kind === 'photo' && item.is_default) && panelText("missing3"),
    !draft.print_areas.length && panelText("missing4"),
    draft.print_areas.some(area => !area.name.trim() || !area.width_mm || !area.height_mm || !area.pixel_width || !area.pixel_height) && panelText("missing5"),
    (!draft.price_ready && !draft.prices || !rows.some(row => row.is_active) ||
      rows.some(row => row.is_active && combinationPrice(row) <= 0)) && panelText("missing6"),
    rows.some(row => row.stock < (row.reserved_stock ?? 0)) && panelText("missing7"),
  ].filter(Boolean);

  function showOnSite(checked: boolean) {
    if (checked && missing.length) { setStep(5); return; }
    if (!checked && data?.item?.status === 'published' && !window.confirm(panelText("rawCatalogForm2") + data.item.affected_products + panelText("rawCatalogForm3"))) return;
    setDraft(current => ({ ...current, status: checked ? 'published' : data?.item?.status === 'published' || data?.item?.status === 'inactive' ? 'inactive' : 'draft' }));
  }

  async function save() {
    if (!draft.category_id) {
      setErrors({ category_id: [panelText("missing")] });
      return;
    }
    if (total > 300) return;
    if (draft.status === "published" && missing.length) { setStep(5); return; }
    setSaving(true);
    setErrors({});
    setFailure('');
    setNotice('');
    try {
      const result = await rawCatalogService.save(id, {
        ...draft, extra_photos: draft.extra_photos?.filter(item => draft.color_keys.includes(item.color_key)),
        options: cleanRawOptions(draft.options), combinations: rows,
        prices: draft.prices && { ...draft.prices, additions: Object.fromEntries(rows.map(row => [
          combinationKey(row), draft.prices?.additions[combinationKey(row)] ?? 0,
        ])) },
        media: draft.media.filter(entry => !entry.color_key || draft.color_keys.includes(entry.color_key)),
        attributes: scopedAttributes(draft.attributes, attributes.fields) ?? [],
      });
      baseline.current = JSON.stringify(result);
      if (draftKey) {
        try { localStorage.removeItem(draftKey); } catch { storageAvailable.current = false; }
      }
      setDraft(result);
      setData(current => current ? { ...current, item: result } : current);
      setNotice(panelText("rawCatalogForm4"));
      if (id === null) router.replace(base + result.id + '/');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.errors ?? {});
        const locale = Object.keys(error.errors ?? {}).find(key => key.startsWith('translations.'))?.split('.')[1];
        if (locale) setLanguage(locale);
        setFailure(error.status === 403 ? panelText("rawCatalogForm5") : error.status === 409
          ? panelText("rawCatalogForm6") : emptyError);
      } else setFailure(emptyError);
    } finally { setSaving(false); }
  }

  function applyBulk() {
    const price = bulk.price === '' ? undefined : Number(bulk.price);
    const stock = bulk.stock === '' ? undefined : Number(bulk.stock);
    if ((price !== undefined && (!Number.isSafeInteger(price) || price < 0))
      || (stock !== undefined && (!Number.isInteger(stock) || stock < 0 || stock > 2147483647))) {
      setErrors(current => ({ ...current, bulk: [panelText("bulk")] }));
      return;
    }
    setErrors(current => ({ ...current, bulk: [] }));
    setDraft(current => ({
      ...current, combinations: rows.map(row => ({
        ...row, price_toman: price ?? row.price_toman, stock: stock ?? row.stock,
        is_active: bulk.active === '' ? row.is_active : bulk.active === 'yes',
      })),
      ...(price !== undefined && rates.rate !== null ? {
        prices: undefined, price_ready: false, price_table: {
          ...rates, production: rates.production.map((tier, i) => i ? tier : { ...tier, amount: price }), additions: {},
        },
      } : {}),
    }));
  }

  const download = (file: RawFile) => {
    void rawCatalogService.download(file).catch(() => setFailure(panelText("download")));
  };
  const slot = (color: string | null, kind: RawMedia['kind'], title: string) => {
    const index = draft.media.findIndex(entry => entry.color_key === color && entry.kind === kind);
    const entry = draft.media[index];
    return <FileSlot title={title} file={entry?.file} disabled={disabled || !canMedia} onDownload={canDownload ? download : undefined}
      error={feedback(`media.${index}.media_id`) || feedback(`media.${index}.is_default`)}
      onClear={() => setDraft(current => ({ ...current, media: current.media.filter(item => item.color_key !== color || item.kind !== kind) }))}
      onPick={() => setPicker({ kind, title, accept: file => setDraft(current => ({
        ...current, media: [
          ...current.media.filter(item => item.color_key !== color || item.kind !== kind),
          { color_key: color, kind, media_id: file.id, is_default: kind === 'photo', file },
        ],
      })) })} />;
  };

  return <Stack gap={2.5}>
    <Paper variant="outlined" sx={{ p: 2 }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} alignItems={{ sm: 'center' }} justifyContent="space-between" gap={1.5}>
        <Stack direction="row" alignItems="center" gap={1.5}>
          <Typography variant="h5" component="h1">{id === null ? panelText("typography") : panelText("typography2")}</Typography>
          <Chip size="small" label={rawStatusLabels[draft.status]} color={draft.status === 'published' ? 'success' : draft.status === 'draft' ? 'warning' : 'default'} />
        </Stack>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <FormControlLabel label={panelText("label")} control={<Switch checked={draft.status === 'published'} disabled={disabled || !canPublish}
            onChange={event => showOnSite(event.target.checked)} />} />
          {data.item?.status === 'published' && <Button component={Link} href={PageUrls.Website.RawProduct(data.item.slug)} target="_blank" rel="noopener">{panelText("button5")}</Button>}
          <Button variant="contained" disabled={disabled || total > 300 || attributes.loading} onClick={() => void save()}>{saving ? panelText("button6") : panelText("save")}</Button>
        </Stack>
      </Stack>
    </Paper>
    {failure && <Alert severity="error">{failure} {Object.values(errors)[0]?.[0]}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
    <Tabs value={step} onChange={(_, value) => setStep(value)} variant="scrollable" scrollButtons="auto" aria-label={panelText("arialabel6")}>
      {[panelText("tabs"), panelText("tabs2"), panelText("tabs3"), panelText("tabs4"), panelText("tabs5"), panelText("tabs6")].map((title, index) =>
        <Tab key={title} label={(index + 1) + '. ' + title} />)}
    </Tabs>
    <Typography variant="caption" role="status">{autoSave}</Typography>
    <Box hidden={step !== 0}>
    <Card title={panelText("title")}>
      {id === null && <TextField select label={panelText("label2")} value="" disabled={disabled}
        onChange={async event => {
          try {
            const source = await rawCatalogService.form(Number(event.target.value), new AbortController().signal);
            if (!source.item) return;
            const { id: _, version: __, slug: ___, ...copy } = source.item;
            setDraft({ ...copy, price_revision: 0, price_ready: false, status: 'draft',
              combinations: copy.combinations.map(row => ({ ...row, stock: 0, reserved_stock: 0 })) });
          } catch { setFailure(panelText("onChange")); }
        }}>
        {data.models.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      </TextField>}
      <Tabs value={language} onChange={(_, value) => setLanguage(value)} aria-label={panelText("arialabel7")}>
        {data.languages.map(item => <Tab key={item.code} value={item.code} label={item.code === 'fa' ? panelText("label3") : item.code === 'en' ? 'English' : item.name} />)}
      </Tabs>
      <TextField label={panelText("label4")} value={text.name ?? ''} disabled={disabled} dir={direction}
        onChange={event => updateText('name', event.target.value)}
        {...invalid(`translations.${language}.name`, panelText("card"))} />
      <TextField select label={panelText("label5")} value={draft.category_id} disabled={disabled} onChange={event => setDraft(current => ({
        ...current, category_id: Number(event.target.value) || '', specifications: {},
      }))} {...invalid('category_id', panelText("textField"))}>
        <MenuItem value="">{panelText("menuItem")}</MenuItem>
        {data.categories.map(category => <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>)}
      </TextField>
      <TextField multiline minRows={3} label={panelText("label6")} dir={direction} value={text.description ?? ''} disabled={disabled}
        onChange={event => updateText('description', event.target.value)} {...invalid(`translations.${language}.description`)} />
      {feedback('translations') && <Alert severity="error">{feedback('translations')}</Alert>}
      {defaults?.specs?.map(field => <TextField key={field} label={field} disabled={disabled}
        value={draft.specifications?.[field] ?? ''} onChange={event => setDraft(current => ({
          ...current, specifications: { ...current.specifications, [field]: event.target.value },
        }))} />)}
      {defaults?.days != null && <Typography>{panelText("typography3")} {defaults.days} {panelText("typography4")}</Typography>}
      {defaults?.sizes && <Typography sx={{ whiteSpace: 'pre-line' }}>{defaults.sizes}</Typography>}
      <TextField select label={panelText("label7")} value={draft.similar_ids ?? []} disabled={disabled}
        slotProps={{ select: { multiple: true } }}
        onChange={event => setDraft(current => ({ ...current, similar_ids: event.target.value as unknown as number[] }))}>
        {data.models.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      </TextField>
    </Card>
    </Box>
    <Box hidden={step !== 2}>
    <Card title={panelText("tabs3")}>
      {slot(null, 'photo', panelText("card2"))}
      <FileSlot title={panelText("title2")} file={draft.model_3d} disabled={disabled || !canMedia} onDownload={canDownload ? download : undefined}
        onClear={() => setDraft(current => ({ ...current, model_3d: null, model_3d_id: null }))}
        onPick={() => setPicker({ kind: 'model3d', title: panelText("title3"), accept: file => setDraft(current => ({ ...current, model_3d: file, model_3d_id: file.id })) })} />
      {draft.color_keys.map(key => <Stack key={key} gap={1}>
        {slot(key, 'photo', panelText("stack") + key)}
        {slot(key, 'mockup', panelText("stack2") + key)}
        {(['back', 'detail', 'sample', 'sample2'] as const).map(side => {
          const title = { back: panelText("back"), detail: panelText("details"), sample: panelText("sample"), sample2: panelText("sample2") }[side] + ' · ' + key;
          const match = (item: { color_key: string; side: string }) => item.color_key === key && item.side === side;
          const update = (file?: RawFile) => setDraft(current => ({
            ...current, extra_photos: [...(current.extra_photos ?? []).filter(item => !match(item)),
              ...(file ? [{ color_key: key, side, media_id: file.id, file }] : [])],
          }));
          return <FileSlot key={side} title={title} file={draft.extra_photos?.find(match)?.file} disabled={disabled || !canMedia}
            onClear={() => update()} onPick={() => setPicker({ kind: 'photo', title, accept: update })} />;
        })}
      </Stack>)}
      <Typography variant="caption" color={feedback('media') ? 'error' : 'text.secondary'}>
        {feedback('media') ?? panelText("typography5")}
      </Typography>
    </Card>
    </Box>
    <Box hidden={step !== 1}>
    <Card title={panelText("title4")}>
      <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 210px), 1fr))', gap: 1 }}>
        {data.choices.color.map(color => {
          const selected = draft.color_keys.includes(color.key);
          const label = color.labels.fa ?? color.labels.en;
          return <Paper key={color.key} variant="outlined" sx={{ px: 1, py: 0.5, borderColor: selected ? 'primary.main' : 'divider' }}>
            <FormControlLabel sx={{ m: 0, width: '100%' }} label={<Stack direction="row" gap={1} alignItems="center">
              <Box component="span" aria-hidden="true" sx={{ height: 20, width: 20, borderRadius: '50%', border: '1px solid', borderColor: 'divider', bgcolor: color.swatch ?? undefined }} />
              {label}
            </Stack>} control={<Checkbox checked={selected} disabled={disabled || !canVariants}
              onChange={event => switchKey('color_keys', color.key, event.target.checked)} />} />

          </Paper>;
        })}
      </Box>
      {feedback('color_keys') && <Alert severity="error">{feedback('color_keys')}</Alert>}
      <Stack direction="row" gap={1} flexWrap="wrap" aria-label={panelText("arialabel8")}>
        {data.choices.size.map(size => <Button key={size.key} dir="ltr" size="small" disabled={disabled || !canVariants}
          aria-pressed={draft.size_keys.includes(size.key)} variant={draft.size_keys.includes(size.key) ? 'contained' : 'outlined'}
          onClick={() => switchKey('size_keys', size.key, !draft.size_keys.includes(size.key))}>{size.labels.en}</Button>)}
      </Stack>
      {feedback('size_keys') && <Alert severity="error">{feedback('size_keys')}</Alert>}
      <Typography variant="subtitle2">{panelText("typography6")}</Typography>
      <Typography variant="caption" color="text.secondary">{panelText("typography7")}</Typography>
      {draft.options.map((option, index) => <Stack key={index} direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <TextField label={panelText("label8")} value={option.name} disabled={disabled || !canVariants}
          onChange={event => changeOption(index, { name: event.target.value })} {...invalid(`options.${index}.name`)} />
        <TextField fullWidth multiline label={panelText("label9")} value={option.values.join('\n')} disabled={disabled || !canVariants}
          onChange={event => changeOption(index, { values: event.target.value.split('\n') })} {...invalid(`options.${index}.values`)} />
        <Button color="error" disabled={disabled || !canVariants} onClick={() => setDraft(current => ({ ...current, options: current.options.filter((_, i) => i !== index) }))}>{panelText("button3")}</Button>
      </Stack>)}
      {feedback('options') && <Alert severity="error">{feedback('options')}</Alert>}
      {draft.options.length < 3 && <Box><Button startIcon={<AddOutlined />} disabled={disabled || !canVariants}
        onClick={() => setDraft(current => ({ ...current, options: [...current.options, { name: '', values: [] }] }))}>{panelText("button7")}</Button></Box>}
    </Card>
    </Box>
    <Box hidden={step !== 1 && step !== 4}>
    <Card title={panelText("title5")}>
      <Typography variant="body2" color="text.secondary">{panelText("typography8")}</Typography>
      {total > 300 && <Alert severity="error">{panelText("alert2")}</Alert>}
      {feedback('combinations') && <Alert severity="error">{feedback('combinations')}</Alert>}
      {!!rows.length && <>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={1.5} alignItems={{ md: 'start' }}>
          <TextField type="number" size="small" label={panelText("label10")} value={bulk.price} disabled={disabled || !canVariants}
            onChange={event => setBulk(current => ({ ...current, price: event.target.value }))} />
          <TextField type="number" size="small" label={panelText("label11")} value={bulk.stock} disabled={disabled || !canVariants || !canStock}
            onChange={event => setBulk(current => ({ ...current, stock: event.target.value }))} />
          <TextField select size="small" label={panelText("label12")} value={bulk.active} disabled={disabled || !canVariants} sx={{ minWidth: 130 }}
            onChange={event => setBulk(current => ({ ...current, active: event.target.value as Bulk['active'] }))}>
            <MenuItem value="">{panelText("menuItem2")}</MenuItem><MenuItem value="yes">{panelText("menuItem3")}</MenuItem><MenuItem value="no">{panelText("menuItem4")}</MenuItem>
          </TextField>
          <Button variant="outlined" disabled={disabled || !canVariants || (!bulk.price && !bulk.stock && !bulk.active)} onClick={applyBulk}>{panelText("button8")}</Button>
        </Stack>
        {feedback('bulk') && <Alert severity="error">{feedback('bulk')}</Alert>}
        <TableContainer>
          <Table size="small" aria-label={panelText("arialabel9")} sx={{ minWidth: 540 }}>
            <TableHead><TableRow><TableCell>{panelText("tableCell")}</TableCell><TableCell>{panelText("tableCell2")}</TableCell><TableCell>{panelText("tableCell3")}</TableCell><TableCell>{panelText("tableCell4")}</TableCell><TableCell>{panelText("menuItem3")}</TableCell></TableRow></TableHead>
            <TableBody>{rows.map((row, index) => {
              const label = [data.choices.color.find(color => color.key === row.color_key)?.labels.fa,
                data.choices.size.find(size => size.key === row.size_key)?.labels.en, ...row.values].filter(Boolean).join(' / ') || panelText("label13");
              return <TableRow key={combinationKey(row)}>
                <TableCell component="th" scope="row"><bdi>{label}</bdi>{feedback(`combinations.${index}`) && <Typography color="error" variant="caption">{feedback(`combinations.${index}`)}</Typography>}</TableCell>
                <TableCell><TextField size="small" type="number" value={rates.rate === null ? row.price_toman : combinationPrice(row)} disabled={disabled || !canVariants}
                  slotProps={{ htmlInput: { min: 0, 'aria-label': panelText("arialabel10") + label } }} onChange={event => changeRow(row, { price_toman: Number(event.target.value) })}
                  {...invalid(`combinations.${index}.price_toman`)} /></TableCell>
                <TableCell><TextField size="small" type="number" value={row.stock} disabled={disabled || !canVariants || !canStock}
                  slotProps={{ htmlInput: { min: row.reserved_stock ?? 0, 'aria-label': panelText("arialabel11") + label } }} onChange={event => changeRow(row, { stock: Number(event.target.value) })}
                  {...invalid(`combinations.${index}.stock`)} /></TableCell>
                <TableCell>{row.reserved_stock ?? 0}</TableCell>
                <TableCell><Switch size="small" checked={row.is_active} disabled={disabled || !canVariants} slotProps={{ input: { 'aria-label': panelText("arialabel12") + label } }}
                  onChange={event => changeRow(row, { is_active: event.target.checked })} /></TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
        </TableContainer>
      </>}
    </Card>
    </Box>
    <Box hidden={step !== 3}>
    <Card title={panelText("title6")}>
      {defaults?.notes && <Typography>{defaults.notes}</Typography>}
      {slot(null, 'mockup', panelText("card3"))}
      <TextField multiline minRows={2} label={panelText("label14")} dir={direction} value={text.print_description ?? ''} disabled={disabled}
        onChange={event => updateText('print_description', event.target.value)}
        {...invalid(`translations.${language}.print_description`, panelText("card4"))} />
      {draft.print_areas.map((area, index) => <Paper key={index} variant="outlined" sx={{ p: 1.75 }}>
        <Stack gap={1.5}>
          <Stack direction="row" gap={1} alignItems="center">
            <TextField fullWidth size="small" label={panelText("label15")} value={area.name} disabled={disabled}
              onChange={event => changeArea(index, { name: event.target.value })} {...invalid(`print_areas.${index}.name`, panelText("stack3"))} />
            <Button color="error" disabled={disabled} onClick={() => {
              if (!window.confirm(panelText("onClick"))) return;
              setDraft(current => ({ ...current, print_areas: current.print_areas.filter((_, i) => i !== index) }));
            }}>{panelText("button3")}</Button>
          </Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: 1.5 }}>
            {([
              ['width_mm', panelText("box")],
              ['height_mm', panelText("box2")],
              ['safe_margin_mm', panelText("box3")],
              ['pixel_width', panelText("box4")],
              ['pixel_height', panelText("box5")],
            ] as const).map(([field, label]) => <TextField key={field} size="small" type="number" label={label} value={area[field]} disabled={disabled}
              onChange={event => changeArea(index, { [field]: Number(event.target.value) })} slotProps={{ htmlInput: { min: field === 'safe_margin_mm' ? 0 : 1 } }}
              {...invalid(`print_areas.${index}.${field}`, field === 'safe_margin_mm' ? panelText("box6") : undefined)} />)}
          </Box>
          <Typography>{area.width_mm / 10} × {area.height_mm / 10} {panelText("typography9")}</Typography>
          <TextField label={panelText("label16")} type="number" value={area.fee_toman ?? 0} disabled={disabled}
            onChange={event => changeArea(index, { fee_toman: Number(event.target.value) })} />
          <TextField select label={panelText("label17")} value={area.side ?? 'front'} disabled={disabled}
            onChange={event => changeArea(index, { side: event.target.value as RawArea['side'] })}>
            <MenuItem value="front">{panelText("menuItem5")}</MenuItem><MenuItem value="back">{panelText("menuItem6")}</MenuItem><MenuItem value="detail">{panelText("details")}</MenuItem>
          </TextField>
          <PrintFrame photo={area.side && area.side !== 'front'
            ? draft.extra_photos?.find(item => item.side === area.side)?.file?.url
            : draft.media.find(item => item.is_default)?.file?.url} frame={area.frame}
            disabled={disabled} onChange={frame => changeArea(index, { frame })} />
          <FileSlot title={panelText("title7")} file={area.guide} disabled={disabled || !canMedia} onDownload={canDownload ? download : undefined}
            error={feedback(`print_areas.${index}.guide_media_id`)}
            onClear={() => changeArea(index, { guide_media_id: null, guide: null })}
            onPick={() => setPicker({ kind: 'mockup', title: panelText("title8"), accept: file => changeArea(index, { guide_media_id: file.id, guide: file }) })} />
        </Stack>
      </Paper>)}
      {draft.print_areas.length < 20 && <Box><Button startIcon={<AddOutlined />} disabled={disabled}
        onClick={() => setDraft(current => ({ ...current, print_areas: [...current.print_areas, { ...emptyArea }] }))}>{panelText("button9")}</Button></Box>}
    </Card>
    </Box>
    <Box hidden={step !== 0}>
    <Accordion variant="outlined" disableGutters defaultExpanded={false}>
      <AccordionSummary expandIcon={<ExpandMore />} id="raw-more" aria-controls="raw-more-content">
        <Typography variant="subtitle1">{panelText("typography10")}</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack gap={2}>
          {!!data.product_types.length && <TextField select label={panelText("label18")} value={draft.product_type ?? ''} disabled={disabled}
            onChange={event => setDraft(current => ({ ...current, product_type: event.target.value || null }))}
            {...invalid('product_type', panelText("textField2"))}>
            <MenuItem value="">{panelText("menuItem7")}</MenuItem>
            {data.product_types.map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
          </TextField>}
          <ProductAttributeFields state={attributes} changes={draft.attributes} errors={errors} disabled={disabled}
            onChange={values => setDraft(current => ({ ...current, attributes: values }))} />
          <TextField label={panelText("label19")} dir={direction} value={text.seo_title ?? ''} disabled={disabled}
            onChange={event => updateText('seo_title', event.target.value)} {...invalid(`translations.${language}.seo_title`, panelText("stack4"))} />
          <TextField multiline minRows={2} label={panelText("label20")} dir={direction} value={text.seo_description ?? ''} disabled={disabled}
            onChange={event => updateText('seo_description', event.target.value)} {...invalid(`translations.${language}.seo_description`)} />
        </Stack>
      </AccordionDetails>
    </Accordion>
    </Box>
    {step === 4 && <Card title={panelText("title9")}>
      <TextField select label={panelText("label21")} value={baseModel} disabled={disabled || !canVariants}
        onChange={async event => {
          const value = event.target.value;
          setBaseModel(value);
          if (!value) return;
          try {
            const source = await rawCatalogService.form(Number(value), new AbortController().signal);
            setDraft(current => ({ ...current, price_table: source.item?.price_table, prices: undefined, price_ready: false }));
          } catch { setFailure(panelText("onChange2")); }
        }}>
        <MenuItem value="">{panelText("menuItem8")}</MenuItem>
        {data.models.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.name}</MenuItem>)}
      </TextField>
      {draft.prices && <Alert severity="success">{panelText("alert3")}</Alert>}
      <PriceEditor id={id ?? 0} rates={rates}
        variants={rows.map(row => ({ key: combinationKey(row), name: [row.color_key, row.size_key, ...row.values].filter(Boolean).join(' / ') || panelText("label13") }))}
        printFee={draft.print_areas[0]?.fee_toman ?? 0} disabled={disabled || !canVariants}
        onChange={price_table => setDraft(current => ({ ...current, price_table, prices: undefined, price_ready: false }))}
        onApply={() => setDraft(current => ({ ...current, prices: rates }))} />
    </Card>}
    {step === 5 && <Card title={panelText("tabs6")}>
      {missing.length ? missing.map(item => <Alert key={String(item)} severity="warning">{item}</Alert>)
        : <Alert severity="success">{panelText("alert4")}</Alert>}
      <Button variant="contained" disabled={disabled || !canPublish || !!missing.length}
        onClick={() => showOnSite(true)}>{panelText("button10")}</Button>
    </Card>}
    <Stack direction="row" justifyContent="space-between">
      <Button disabled={step === 0} onClick={() => setStep(step - 1)}>{panelText("back2")}</Button>
      <Button disabled={step === 5} onClick={() => setStep(step + 1)}>{panelText("button11")}</Button>
    </Stack>
    {picker && <RawMediaPicker kind={picker.kind} title={picker.title} printLimit={data.print_file_max_kb}
      onClose={() => setPicker(null)} onPick={file => { picker.accept(file); setPicker(null); }} />}
  </Stack>;
}
