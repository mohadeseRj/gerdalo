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

const emptyDraft: RawDraft = {
  status: 'draft', category_id: '', product_type: null, translations: {}, color_keys: [], size_keys: [],
  options: [], combinations: [], media: [], print_areas: [], attributes: [],
};
const emptyArea: RawArea = { name: '', width_mm: 0, height_mm: 0, safe_margin_mm: 0, pixel_width: 0, pixel_height: 0, guide_media_id: null };
const base = PageUrls.WebsiteDashboard.CatalogRawProducts;
const emptyError = 'ذخیرهٔ کالا انجام نشد. دوباره تلاش کنید.';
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
  return <Stack gap={0.75} sx={{ minWidth: 0, p: 1.25, border: '1px solid', borderColor: error ? 'error.main' : 'divider', borderRadius: 1.5 }}>
    <Typography variant="body2" fontWeight={600}>{title}</Typography>
    {file && <Stack direction="row" gap={1} alignItems="center" sx={{ minWidth: 0 }}>
      {file.url && <Box component="img" src={mediaUrl(file.url)} alt="" sx={{ width: 52, height: 52, flexShrink: 0, objectFit: 'cover', borderRadius: 0.75 }} />}
      <Typography variant="caption" noWrap dir="auto">{file.name}</Typography>
    </Stack>}
    <Stack direction="row" gap={0.5} flexWrap="wrap">
      <Button size="small" variant={file ? 'text' : 'outlined'} disabled={disabled} onClick={onPick} aria-label={(file ? 'تغییر ' : 'انتخاب ') + title}>
        {file ? 'تغییر فایل' : 'انتخاب فایل'}
      </Button>
      {file && <Button size="small" color="error" disabled={disabled} onClick={onClear} aria-label={'برداشتن ' + title}>برداشتن</Button>}
      {file && !file.url && onDownload && <Button size="small" onClick={() => onDownload(file)} aria-label={'دریافت ' + title}>دریافت</Button>}
    </Stack>
    {error && <Typography variant="caption" color="error">{error}</Typography>}
  </Stack>;
}

type Picker = { kind: RawMedia['kind']; title: string; accept: (file: RawFile) => void };
type Errors = Record<string, string[]>;
type Bulk = { price: string; stock: string; active: '' | 'yes' | 'no' };

export default function RawCatalogForm({ id }: { id: number | null }) {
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
        setNotice('پیش‌نویس این دستگاه بازیابی شد.');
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
      rawCatalogService.draft(id, draft, controller.signal).then(() => setAutoSave('پیش‌نویس ذخیره شد.'))
        .catch(() => { if (!controller.signal.aborted) setAutoSave('ذخیرهٔ خودکار انجام نشد.'); });
    }, 850);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [data, draft, id, canEdit, saving]);

  const rates = useMemo(() => editRates(draft.price_table), [draft.price_table]);
  if (loadError) return <Alert severity="error" action={<Button onClick={() => setAttempt(value => value + 1)}>تلاش دوباره</Button>}>اطلاعات کالا دریافت نشد.</Alert>;
  if (!data) return <LinearProgress aria-label="در حال بارگذاری کالا" />;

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
    !draft.category_id && 'دستهٔ کالا را انتخاب کنید.',
    !Object.values(draft.translations).some(item => item.name?.trim() && item.description?.trim()) && 'نام و توضیح را کامل کنید.',
    !draft.media.some(item => item.kind === 'photo' && item.is_default) && 'تصویر اصلی را انتخاب کنید.',
    !draft.print_areas.length && 'دست‌کم یک محل چاپ تعریف کنید.',
    draft.print_areas.some(area => !area.name.trim() || !area.width_mm || !area.height_mm || !area.pixel_width || !area.pixel_height) && 'ابعاد و نام محل چاپ را کامل کنید.',
    (!draft.price_ready && !draft.prices || !rows.some(row => row.is_active) ||
      rows.some(row => row.is_active && combinationPrice(row) <= 0)) && 'جدول قیمت را کامل و اعمال کنید.',
    rows.some(row => row.stock < (row.reserved_stock ?? 0)) && 'موجودی از تعداد رزروشده کمتر است.',
  ].filter(Boolean);

  function showOnSite(checked: boolean) {
    if (checked && missing.length) { setStep(5); return; }
    if (!checked && data?.item?.status === 'published' && !window.confirm('با توقف مدل، ' + data.item.affected_products + ' محصول متأثر می‌شود. ادامه می‌دهید؟')) return;
    setDraft(current => ({ ...current, status: checked ? 'published' : data?.item?.status === 'published' || data?.item?.status === 'inactive' ? 'inactive' : 'draft' }));
  }

  async function save() {
    if (!draft.category_id) {
      setErrors({ category_id: ['دستهٔ کالا را انتخاب کنید.'] });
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
      setNotice('کالا ذخیره شد.');
      if (id === null) router.replace(base + result.id + '/');
    } catch (error) {
      if (error instanceof ApiError) {
        setErrors(error.errors ?? {});
        const locale = Object.keys(error.errors ?? {}).find(key => key.startsWith('translations.'))?.split('.')[1];
        if (locale) setLanguage(locale);
        setFailure(error.status === 403 ? 'اجازهٔ ذخیرهٔ این تغییر را ندارید.' : error.status === 409
          ? 'اطلاعات کالا تغییر کرده است. صفحه را دوباره بارگذاری کنید.' : emptyError);
      } else setFailure(emptyError);
    } finally { setSaving(false); }
  }

  function applyBulk() {
    const price = bulk.price === '' ? undefined : Number(bulk.price);
    const stock = bulk.stock === '' ? undefined : Number(bulk.stock);
    if ((price !== undefined && (!Number.isSafeInteger(price) || price < 0))
      || (stock !== undefined && (!Number.isInteger(stock) || stock < 0 || stock > 2147483647))) {
      setErrors(current => ({ ...current, bulk: ['قیمت و موجودی باید عدد صحیح نامنفی باشند.'] }));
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
    void rawCatalogService.download(file).catch(() => setFailure('دریافت این فایل انجام نشد.'));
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
          <Typography variant="h5" component="h1">{id === null ? 'کالای خام جدید' : 'ویرایش کالای خام'}</Typography>
          <Chip size="small" label={rawStatusLabels[draft.status]} color={draft.status === 'published' ? 'success' : draft.status === 'draft' ? 'warning' : 'default'} />
        </Stack>
        <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
          <FormControlLabel label="نمایش در سایت" control={<Switch checked={draft.status === 'published'} disabled={disabled || !canPublish}
            onChange={event => showOnSite(event.target.checked)} />} />
          {data.item?.status === 'published' && <Button component={Link} href={PageUrls.Website.RawProduct(data.item.slug)} target="_blank" rel="noopener">مشاهدهٔ کالا</Button>}
          <Button variant="contained" disabled={disabled || total > 300 || attributes.loading} onClick={() => void save()}>{saving ? 'در حال ذخیره' : 'ذخیره'}</Button>
        </Stack>
      </Stack>
    </Paper>
    {failure && <Alert severity="error">{failure} {Object.values(errors)[0]?.[0]}</Alert>}
    {notice && <Alert severity="success" onClose={() => setNotice('')}>{notice}</Alert>}
    <Tabs value={step} onChange={(_, value) => setStep(value)} variant="scrollable" scrollButtons="auto" aria-label="مراحل ساخت مدل">
      {['معرفی', 'رنگ، سایز و موجودی', 'تصاویر', 'محل‌های چاپ', 'قیمت', 'انتشار'].map((title, index) =>
        <Tab key={title} label={(index + 1) + '. ' + title} />)}
    </Tabs>
    <Typography variant="caption" role="status">{autoSave}</Typography>
    <Box hidden={step !== 0}>
    <Card title="مشخصات">
      {id === null && <TextField select label="ساخت از روی مدل دیگر" value="" disabled={disabled}
        onChange={async event => {
          try {
            const source = await rawCatalogService.form(Number(event.target.value), new AbortController().signal);
            if (!source.item) return;
            const { id: _, version: __, slug: ___, ...copy } = source.item;
            setDraft({ ...copy, price_revision: 0, price_ready: false, status: 'draft',
              combinations: copy.combinations.map(row => ({ ...row, stock: 0, reserved_stock: 0 })) });
          } catch { setFailure('دریافت مدل انجام نشد.'); }
        }}>
        {data.models.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      </TextField>}
      <Tabs value={language} onChange={(_, value) => setLanguage(value)} aria-label="زبان مشخصات">
        {data.languages.map(item => <Tab key={item.code} value={item.code} label={item.code === 'fa' ? 'فارسی' : item.code === 'en' ? 'English' : item.name} />)}
      </Tabs>
      <TextField label="نام کالا" value={text.name ?? ''} disabled={disabled} dir={direction}
        onChange={event => updateText('name', event.target.value)}
        {...invalid(`translations.${language}.name`, 'همین نام در فهرست و صفحهٔ کالا نمایش داده می‌شود.')} />
      <TextField select label="دسته" value={draft.category_id} disabled={disabled} onChange={event => setDraft(current => ({
        ...current, category_id: Number(event.target.value) || '', specifications: {},
      }))} {...invalid('category_id', 'دسته تعیین می‌کند چه ویژگی‌هایی برای کالا در دسترس باشند.')}>
        <MenuItem value="">انتخاب دسته</MenuItem>
        {data.categories.map(category => <MenuItem key={category.id} value={category.id}>{category.name}</MenuItem>)}
      </TextField>
      <TextField multiline minRows={3} label="توضیح" dir={direction} value={text.description ?? ''} disabled={disabled}
        onChange={event => updateText('description', event.target.value)} {...invalid(`translations.${language}.description`)} />
      {feedback('translations') && <Alert severity="error">{feedback('translations')}</Alert>}
      {defaults?.specs?.map(field => <TextField key={field} label={field} disabled={disabled}
        value={draft.specifications?.[field] ?? ''} onChange={event => setDraft(current => ({
          ...current, specifications: { ...current.specifications, [field]: event.target.value },
        }))} />)}
      {defaults?.days != null && <Typography>آماده‌سازی در {defaults.days} روز کاری</Typography>}
      {defaults?.sizes && <Typography sx={{ whiteSpace: 'pre-line' }}>{defaults.sizes}</Typography>}
      <TextField select label="مدل‌های مشابه" value={draft.similar_ids ?? []} disabled={disabled}
        slotProps={{ select: { multiple: true } }}
        onChange={event => setDraft(current => ({ ...current, similar_ids: event.target.value as unknown as number[] }))}>
        {data.models.map(item => <MenuItem key={item.id} value={item.id}>{item.name}</MenuItem>)}
      </TextField>
    </Card>
    </Box>
    <Box hidden={step !== 2}>
    <Card title="تصاویر">
      {slot(null, 'photo', 'عکس پیش‌فرض کالا')}
      <FileSlot title="مدل سه‌بعدی GLB" file={draft.model_3d} disabled={disabled || !canMedia} onDownload={canDownload ? download : undefined}
        onClear={() => setDraft(current => ({ ...current, model_3d: null, model_3d_id: null }))}
        onPick={() => setPicker({ kind: 'model3d', title: 'مدل سه‌بعدی', accept: file => setDraft(current => ({ ...current, model_3d: file, model_3d_id: file.id })) })} />
      {draft.color_keys.map(key => <Stack key={key} gap={1}>
        {slot(key, 'photo', 'نمای جلو · ' + key)}
        {slot(key, 'mockup', 'نمونهٔ چاپ · ' + key)}
        {(['back', 'detail', 'sample', 'sample2'] as const).map(side => {
          const title = { back: 'نمای پشت', detail: 'جزئیات', sample: 'عکس نمونهٔ چاپ ۱', sample2: 'عکس نمونهٔ چاپ ۲' }[side] + ' · ' + key;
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
        {feedback('media') ?? 'برای انتشار دست‌کم یک عکس پیش‌فرض لازم است. آدرس صفحه هنگام ذخیره ساخته می‌شود.'}
      </Typography>
    </Card>
    </Box>
    <Box hidden={step !== 1}>
    <Card title="رنگ‌ها و سایزها">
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
      <Stack direction="row" gap={1} flexWrap="wrap" aria-label="سایزها">
        {data.choices.size.map(size => <Button key={size.key} dir="ltr" size="small" disabled={disabled || !canVariants}
          aria-pressed={draft.size_keys.includes(size.key)} variant={draft.size_keys.includes(size.key) ? 'contained' : 'outlined'}
          onClick={() => switchKey('size_keys', size.key, !draft.size_keys.includes(size.key))}>{size.labels.en}</Button>)}
      </Stack>
      {feedback('size_keys') && <Alert severity="error">{feedback('size_keys')}</Alert>}
      <Typography variant="subtitle2">گزینه‌های دلخواه</Typography>
      <Typography variant="caption" color="text.secondary">تا سه گزینه مثل ظرفیت یا مدل گوشی اضافه کنید. هر مقدار را در یک خط بنویسید.</Typography>
      {draft.options.map((option, index) => <Stack key={index} direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
        <TextField label="نام گزینه" value={option.name} disabled={disabled || !canVariants}
          onChange={event => changeOption(index, { name: event.target.value })} {...invalid(`options.${index}.name`)} />
        <TextField fullWidth multiline label="مقدارها" value={option.values.join('\n')} disabled={disabled || !canVariants}
          onChange={event => changeOption(index, { values: event.target.value.split('\n') })} {...invalid(`options.${index}.values`)} />
        <Button color="error" disabled={disabled || !canVariants} onClick={() => setDraft(current => ({ ...current, options: current.options.filter((_, i) => i !== index) }))}>برداشتن</Button>
      </Stack>)}
      {feedback('options') && <Alert severity="error">{feedback('options')}</Alert>}
      {draft.options.length < 3 && <Box><Button startIcon={<AddOutlined />} disabled={disabled || !canVariants}
        onClick={() => setDraft(current => ({ ...current, options: [...current.options, { name: '', values: [] }] }))}>افزودن گزینه</Button></Box>}
    </Card>
    </Box>
    <Box hidden={step !== 1 && step !== 4}>
    <Card title="قیمت و موجودی">
      <Typography variant="body2" color="text.secondary">قیمت به تومان و موجودی برای هر ترکیب جداگانه است.</Typography>
      {total > 300 && <Alert severity="error">تعداد ترکیب‌ها از ۳۰۰ بیشتر است. تعداد انتخاب‌ها را کم کنید.</Alert>}
      {feedback('combinations') && <Alert severity="error">{feedback('combinations')}</Alert>}
      {!!rows.length && <>
        <Stack direction={{ xs: 'column', md: 'row' }} gap={1.5} alignItems={{ md: 'start' }}>
          <TextField type="number" size="small" label="قیمت همه" value={bulk.price} disabled={disabled || !canVariants}
            onChange={event => setBulk(current => ({ ...current, price: event.target.value }))} />
          <TextField type="number" size="small" label="موجودی همه" value={bulk.stock} disabled={disabled || !canVariants || !canStock}
            onChange={event => setBulk(current => ({ ...current, stock: event.target.value }))} />
          <TextField select size="small" label="وضعیت همه" value={bulk.active} disabled={disabled || !canVariants} sx={{ minWidth: 130 }}
            onChange={event => setBulk(current => ({ ...current, active: event.target.value as Bulk['active'] }))}>
            <MenuItem value="">بدون تغییر</MenuItem><MenuItem value="yes">فعال</MenuItem><MenuItem value="no">غیرفعال</MenuItem>
          </TextField>
          <Button variant="outlined" disabled={disabled || !canVariants || (!bulk.price && !bulk.stock && !bulk.active)} onClick={applyBulk}>اعمال به همه</Button>
        </Stack>
        {feedback('bulk') && <Alert severity="error">{feedback('bulk')}</Alert>}
        <TableContainer>
          <Table size="small" aria-label="قیمت و موجودی ترکیب‌ها" sx={{ minWidth: 540 }}>
            <TableHead><TableRow><TableCell>ترکیب</TableCell><TableCell>قیمت پایه (تومان)</TableCell><TableCell>موجودی</TableCell><TableCell>رزروشده</TableCell><TableCell>فعال</TableCell></TableRow></TableHead>
            <TableBody>{rows.map((row, index) => {
              const label = [data.choices.color.find(color => color.key === row.color_key)?.labels.fa,
                data.choices.size.find(size => size.key === row.size_key)?.labels.en, ...row.values].filter(Boolean).join(' / ') || 'ترکیب پایه';
              return <TableRow key={combinationKey(row)}>
                <TableCell component="th" scope="row"><bdi>{label}</bdi>{feedback(`combinations.${index}`) && <Typography color="error" variant="caption">{feedback(`combinations.${index}`)}</Typography>}</TableCell>
                <TableCell><TextField size="small" type="number" value={rates.rate === null ? row.price_toman : combinationPrice(row)} disabled={disabled || !canVariants}
                  slotProps={{ htmlInput: { min: 0, 'aria-label': 'قیمت ' + label } }} onChange={event => changeRow(row, { price_toman: Number(event.target.value) })}
                  {...invalid(`combinations.${index}.price_toman`)} /></TableCell>
                <TableCell><TextField size="small" type="number" value={row.stock} disabled={disabled || !canVariants || !canStock}
                  slotProps={{ htmlInput: { min: row.reserved_stock ?? 0, 'aria-label': 'موجودی ' + label } }} onChange={event => changeRow(row, { stock: Number(event.target.value) })}
                  {...invalid(`combinations.${index}.stock`)} /></TableCell>
                <TableCell>{row.reserved_stock ?? 0}</TableCell>
                <TableCell><Switch size="small" checked={row.is_active} disabled={disabled || !canVariants} slotProps={{ input: { 'aria-label': 'فعال بودن ' + label } }}
                  onChange={event => changeRow(row, { is_active: event.target.checked })} /></TableCell>
              </TableRow>;
            })}</TableBody>
          </Table>
        </TableContainer>
      </>}
    </Card>
    </Box>
    <Box hidden={step !== 3}>
    <Card title="راهنمای چاپ">
      {defaults?.notes && <Typography>{defaults.notes}</Typography>}
      {slot(null, 'mockup', 'فایل نمونهٔ چاپ کالا')}
      <TextField multiline minRows={2} label="توضیحات چاپ" dir={direction} value={text.print_description ?? ''} disabled={disabled}
        onChange={event => updateText('print_description', event.target.value)}
        {...invalid(`translations.${language}.print_description`, 'توضیحات در زبان انتخاب‌شدهٔ کارت مشخصات ذخیره می‌شوند.')} />
      {draft.print_areas.map((area, index) => <Paper key={index} variant="outlined" sx={{ p: 1.75 }}>
        <Stack gap={1.5}>
          <Stack direction="row" gap={1} alignItems="center">
            <TextField fullWidth size="small" label="نام ناحیه" value={area.name} disabled={disabled}
              onChange={event => changeArea(index, { name: event.target.value })} {...invalid(`print_areas.${index}.name`, 'مثل جلو یا پشت')} />
            <Button color="error" disabled={disabled} onClick={() => {
              if (!window.confirm('این ناحیهٔ چاپ برداشته شود؟')) return;
              setDraft(current => ({ ...current, print_areas: current.print_areas.filter((_, i) => i !== index) }));
            }}>برداشتن</Button>
          </Stack>
          <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 155px), 1fr))', gap: 1.5 }}>
            {([
              ['width_mm', 'عرض چاپ (میلی‌متر)'],
              ['height_mm', 'ارتفاع چاپ (میلی‌متر)'],
              ['safe_margin_mm', 'حاشیهٔ امن (میلی‌متر)'],
              ['pixel_width', 'عرض پیشنهادی (پیکسل)'],
              ['pixel_height', 'ارتفاع پیشنهادی (پیکسل)'],
            ] as const).map(([field, label]) => <TextField key={field} size="small" type="number" label={label} value={area[field]} disabled={disabled}
              onChange={event => changeArea(index, { [field]: Number(event.target.value) })} slotProps={{ htmlInput: { min: field === 'safe_margin_mm' ? 0 : 1 } }}
              {...invalid(`print_areas.${index}.${field}`, field === 'safe_margin_mm' ? 'فاصله از هر لبهٔ چاپ' : undefined)} />)}
          </Box>
          <Typography>{area.width_mm / 10} × {area.height_mm / 10} سانتی‌متر</Typography>
          <TextField label="تعرفهٔ چاپ (تومان)" type="number" value={area.fee_toman ?? 0} disabled={disabled}
            onChange={event => changeArea(index, { fee_toman: Number(event.target.value) })} />
          <TextField select label="نمای محصول" value={area.side ?? 'front'} disabled={disabled}
            onChange={event => changeArea(index, { side: event.target.value as RawArea['side'] })}>
            <MenuItem value="front">جلو</MenuItem><MenuItem value="back">پشت</MenuItem><MenuItem value="detail">جزئیات</MenuItem>
          </TextField>
          <PrintFrame photo={area.side && area.side !== 'front'
            ? draft.extra_photos?.find(item => item.side === area.side)?.file?.url
            : draft.media.find(item => item.is_default)?.file?.url} frame={area.frame}
            disabled={disabled} onChange={frame => changeArea(index, { frame })} />
          <FileSlot title="فایل راهنما (اختیاری)" file={area.guide} disabled={disabled || !canMedia} onDownload={canDownload ? download : undefined}
            error={feedback(`print_areas.${index}.guide_media_id`)}
            onClear={() => changeArea(index, { guide_media_id: null, guide: null })}
            onPick={() => setPicker({ kind: 'mockup', title: 'فایل راهنمای چاپ', accept: file => changeArea(index, { guide_media_id: file.id, guide: file }) })} />
        </Stack>
      </Paper>)}
      {draft.print_areas.length < 20 && <Box><Button startIcon={<AddOutlined />} disabled={disabled}
        onClick={() => setDraft(current => ({ ...current, print_areas: [...current.print_areas, { ...emptyArea }] }))}>افزودن ناحیهٔ چاپ</Button></Box>}
    </Card>
    </Box>
    <Box hidden={step !== 0}>
    <Accordion variant="outlined" disableGutters defaultExpanded={false}>
      <AccordionSummary expandIcon={<ExpandMore />} id="raw-more" aria-controls="raw-more-content">
        <Typography variant="subtitle1">تنظیمات بیشتر</Typography>
      </AccordionSummary>
      <AccordionDetails>
        <Stack gap={2}>
          {!!data.product_types.length && <TextField select label="نوع کالا در استودیو" value={draft.product_type ?? ''} disabled={disabled}
            onChange={event => setDraft(current => ({ ...current, product_type: event.target.value || null }))}
            {...invalid('product_type', 'این انتخاب تعیین می‌کند طراح کالا را در کدام نوع ببیند.')}>
            <MenuItem value="">انتخاب نشده</MenuItem>
            {data.product_types.map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
          </TextField>}
          <ProductAttributeFields state={attributes} changes={draft.attributes} errors={errors} disabled={disabled}
            onChange={values => setDraft(current => ({ ...current, attributes: values }))} />
          <TextField label="عنوان در جست‌وجو" dir={direction} value={text.seo_title ?? ''} disabled={disabled}
            onChange={event => updateText('seo_title', event.target.value)} {...invalid(`translations.${language}.seo_title`, 'در صورت خالی بودن، نام کالا استفاده می‌شود.')} />
          <TextField multiline minRows={2} label="توضیح در جست‌وجو" dir={direction} value={text.seo_description ?? ''} disabled={disabled}
            onChange={event => updateText('seo_description', event.target.value)} {...invalid(`translations.${language}.seo_description`)} />
        </Stack>
      </AccordionDetails>
    </Accordion>
    </Box>
    {step === 4 && <Card title="قیمت یک عدد">
      <TextField select label="محصول پایه" value={baseModel} disabled={disabled || !canVariants}
        onChange={async event => {
          const value = event.target.value;
          setBaseModel(value);
          if (!value) return;
          try {
            const source = await rawCatalogService.form(Number(value), new AbortController().signal);
            setDraft(current => ({ ...current, price_table: source.item?.price_table, prices: undefined, price_ready: false }));
          } catch { setFailure('دریافت قیمت مدل پایه انجام نشد.'); }
        }}>
        <MenuItem value="">قیمت همین مدل</MenuItem>
        {data.models.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.name}</MenuItem>)}
      </TextField>
      {draft.prices && <Alert severity="success">جدول با ذخیرهٔ مدل ثبت می‌شود.</Alert>}
      <PriceEditor id={id ?? 0} rates={rates}
        variants={rows.map(row => ({ key: combinationKey(row), name: [row.color_key, row.size_key, ...row.values].filter(Boolean).join(' / ') || 'ترکیب پایه' }))}
        printFee={draft.print_areas[0]?.fee_toman ?? 0} disabled={disabled || !canVariants}
        onChange={price_table => setDraft(current => ({ ...current, price_table, prices: undefined, price_ready: false }))}
        onApply={() => setDraft(current => ({ ...current, prices: rates }))} />
    </Card>}
    {step === 5 && <Card title="انتشار">
      {missing.length ? missing.map(item => <Alert key={String(item)} severity="warning">{item}</Alert>)
        : <Alert severity="success">مدل آمادهٔ انتشار است.</Alert>}
      <Button variant="contained" disabled={disabled || !canPublish || !!missing.length}
        onClick={() => showOnSite(true)}>آماده‌سازی برای انتشار</Button>
    </Card>}
    <Stack direction="row" justifyContent="space-between">
      <Button disabled={step === 0} onClick={() => setStep(step - 1)}>بازگشت</Button>
      <Button disabled={step === 5} onClick={() => setStep(step + 1)}>ادامه</Button>
    </Stack>
    {picker && <RawMediaPicker kind={picker.kind} title={picker.title} printLimit={data.print_file_max_kb}
      onClose={() => setPicker(null)} onPick={file => { picker.accept(file); setPicker(null); }} />}
  </Stack>;
}
