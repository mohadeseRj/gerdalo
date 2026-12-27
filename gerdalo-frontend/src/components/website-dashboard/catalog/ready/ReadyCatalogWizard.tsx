'use client';

import { useEffect, useRef, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Checkbox, Chip, FormControlLabel,
  LinearProgress, MenuItem, Paper, Slider, Stack, Step, StepLabel, Stepper, Tab, Tabs, TextField, Typography,
} from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import { Link, useRouter } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';
import { localDateInput } from '@/lib/catalog-publication-form';
import { PageUrls } from '@/lib/pages';
import { hasPermission } from '@/lib/permissions';
import { productImageUrl } from '@/lib/product-format';
import { readyPrice, toggleReadyColor } from '@/lib/ready-catalog-form';
import { categoryAttributePath, scopedAttributes } from '@/services/catalogAttributesService';
import { readyCatalogService, type Placement, type ReadyDraft, type ReadyFormData, type ReadySource } from '@/services/readyCatalogService';
import { catalogDesignPage } from '@/services/catalogDesignService';
import { designStatusLabels } from '../designs/CatalogDesignStatus';
import type { RawFile, RawText } from '@/services/rawCatalogService';
import ProductAttributeFields, { useProductAttributeFields } from '@/components/catalog/ProductAttributeFields';
import RawMediaPicker from '../raw/RawMediaPicker';

const base = PageUrls.WebsiteDashboard.CatalogProducts;
const steps = ['کالا و طرح', 'رنگ و سایز', 'قیمت', 'نام و توضیح'];
const initial: ReadyDraft = {
  raw_id: null, design: null, variant_ids: [], placement: { x: 25, y: 25, width: 50, height: 50 },
  share_toman: 0, discount_percent: 0, discount_starts_at: '', discount_ends_at: '', status: 'draft',
  cover_color: null, overrides: [], translations: {}, attributes: [],
};
const number = new Intl.NumberFormat('fa-IR');

function Preview({ photo, design, placement, override, onPlace }: {
  photo?: RawFile; design: string; placement: Placement; override?: RawFile;
  onPlace?: (patch: Partial<Placement>) => void;
}) {
  const background = override?.url ?? photo?.url;
  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  return <Box sx={{ position: 'relative', bgcolor: 'action.hover', overflow: 'hidden', borderRadius: 2 }}>
    {background ? <Box component="img" src={productImageUrl(background, api)} alt="پیش‌نمایش محصول" sx={{ width: '100%', display: 'block' }} />
      : <Typography sx={{ p: 2 }} color="text.secondary">برای این رنگ عکس انتخاب کنید.</Typography>}
    {background && design && !override && <Box sx={{
      position: 'absolute', left: placement.x + '%', top: placement.y + '%', width: placement.width + '%', height: placement.height + '%',
      outline: onPlace ? '1px dashed' : 'none', cursor: onPlace ? 'move' : undefined, touchAction: 'none',
    }} onPointerDown={onPlace ? event => event.currentTarget.setPointerCapture(event.pointerId) : undefined}
    onPointerMove={onPlace ? event => {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const rect = event.currentTarget.parentElement?.getBoundingClientRect();
      if (!rect?.width || !rect.height) return;
      const x = Math.round((event.clientX - rect.left) / rect.width * 100 - placement.width / 2);
      const y = Math.round((event.clientY - rect.top) / rect.height * 100 - placement.height / 2);
      onPlace({ x: Math.max(0, Math.min(100 - placement.width, x)), y: Math.max(0, Math.min(100 - placement.height, y)) });
    } : undefined}>
      <Box component="img" src={design} alt="" draggable={false} sx={{ width: '100%', height: '100%', objectFit: 'contain', objectPosition: 'left top', pointerEvents: 'none' }} />
    </Box>}
  </Box>;
}

export default function ReadyCatalogWizard({ id }: { id: number | null }) {
  const { user } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState<ReadyFormData>();
  const [draft, setDraft] = useState(initial);
  const [source, setSource] = useState<ReadySource>();
  const [step, setStep] = useState(0);
  const [locale, setLocale] = useState('fa');
  const [designer, setDesigner] = useState('');
  const [designImage, setDesignImage] = useState('');
  const [picker, setPicker] = useState<string | null | undefined>();
  const [error, setError] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const baseline = useRef('');
  const selectedRaw = useRef<number | null>(null);
  const draftKey = user ? 'gerdalo.readyCatalog.' + user.id + '.' + (id ?? 'new') : null;
  const canEdit = hasPermission(user?.permissions, id ? 'catalog.products.update' : 'catalog.products.create')
    && hasPermission(user?.permissions, 'catalog.variants.manage') && hasPermission(user?.permissions, 'catalog.images.manage')
    && hasPermission(user?.permissions, 'designers.designs.view');
  const canPublish = hasPermission(user?.permissions, 'catalog.products.publish');
  const attr = useProductAttributeFields(source ? categoryAttributePath(source.category_id) : null);
  const selected = source?.variants.filter(variant => draft.variant_ids.includes(variant.id)) ?? [];
  const colors = [...new Set(source?.variants.map(variant => variant.color_key) ?? [])];
  const chosenColors = [...new Set(selected.map(variant => variant.color_key))];
  const colorLabel = (color: string | null) => color === null ? 'ترکیب پایه' : source?.colors.find(item => item.key === color)?.labels.fa ?? color;
  const set = (patch: Partial<ReadyDraft>) => setDraft(value => ({ ...value, ...patch }));
  const hint = (field: string) => ({ error: Boolean(errors[field]?.length), helperText: errors[field]?.[0] });
  const hasTable = selected.some(row => row.estimate?.design != null);
  const prices = selected.length ? readyPrice(Math.min(...selected.map(row => hasTable ? row.estimate!.unit : row.price_toman)),
    hasTable ? 0 : draft.share_toman, draft.discount_percent) : null;

  useEffect(() => {
    if (!draftKey) return;
    const abort = new AbortController();
    readyCatalogService.form(id, abort.signal).then(result => {
      const item = result.item;
      const loaded = item ? {
        ...item, discount_starts_at: localDateInput(item.discount_starts_at), discount_ends_at: localDateInput(item.discount_ends_at),
        translations: Object.fromEntries(Object.entries(item.translations).map(([code, text]) => [code, { ...text, ...item.seo[code] }])),
      } : initial;
      baseline.current = JSON.stringify(loaded);
      let recovered: ReadyDraft | null = null;
      try { recovered = JSON.parse(localStorage.getItem(draftKey) ?? 'null'); } catch { /* local storage is optional */ }
      if (!abort.signal.aborted) {
        const content = recovered?.version === loaded.version && recovered ? recovered : loaded;
        selectedRaw.current = content.raw_id;
        setDraft(content);
        setLocale(result.languages.find(language => language.code === 'fa')?.code ?? result.languages[0]?.code ?? 'fa');
        setForm(result);
      }
    }).catch(() => { if (!abort.signal.aborted) setError('اطلاعات محصول دریافت نشد.'); });
    return () => abort.abort();
  }, [id, draftKey]);

  useEffect(() => {
    if (!form || !draftKey || !canEdit || JSON.stringify(draft) === baseline.current) return;
    try { localStorage.setItem(draftKey, JSON.stringify(draft)); } catch { /* local storage is optional */ }
  }, [form, draftKey, draft, canEdit]);

  useEffect(() => {
    if (!draft.raw_id) return;
    const abort = new AbortController();
    readyCatalogService.source(draft.raw_id, abort.signal).then(result => {
      if (abort.signal.aborted) return;
      setSource(result);
      const newSource = selectedRaw.current !== draft.raw_id;
      selectedRaw.current = draft.raw_id;
      setDraft(value => {
        const freshDesign = result.designs.find(item => item.id === value.design?.id);
        const approvedNow = freshDesign?.review_status === 'approved' && value.design?.review_status !== 'approved';
        return {
          ...value, design: freshDesign ?? value.design,
          share_toman: newSource || (approvedNow && value.share_toman === result.share_min_toman)
            ? freshDesign?.review_share_toman ?? result.share_min_toman : value.share_toman,
          attributes: newSource ? result.attributes : value.attributes,
        };
      });
    }).catch(() => { if (!abort.signal.aborted) setError('ترکیب‌ها و طرح‌های این کالا دریافت نشد.'); });
    return () => abort.abort();
  }, [draft.raw_id]);

  useEffect(() => {
    setDesignImage('');
    if (!draft.design) return;
    const abort = new AbortController();
    let url = '';
    readyCatalogService.preview(draft.design, abort.signal).then(blob => {
      if (!abort.signal.aborted) {
        url = URL.createObjectURL(blob);
        setDesignImage(url);
      }
    }).catch(() => { if (!abort.signal.aborted) setError('پیش‌نمایش طرح دریافت نشد.'); });
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); };
  }, [draft.design]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setSaved(false);
    setErrors({});
    setError('');
    try { await action(); }
    catch (failure) {
      if (failure instanceof ApiError) setErrors(failure.errors ?? {});
      setError(failure instanceof ApiError && failure.errors ? Object.values(failure.errors)[0]?.[0] ?? 'تغییر ذخیره نشد.' : 'عملیات انجام نشد. دوباره تلاش کنید.');
    } finally { setBusy(false); }
  }

  const save = () => run(async () => {
    const result = await readyCatalogService.save(id, {
      ...draft, cover_color: chosenColors.includes(draft.cover_color) ? draft.cover_color : chosenColors[0] ?? null,
      overrides: draft.overrides.filter(entry => chosenColors.includes(entry.color_key)),
      attributes: scopedAttributes(draft.attributes, attr.fields) ?? [],
    });
    const updated = { ...draft, version: result.version };
    baseline.current = JSON.stringify(updated);
    setDraft(updated);
    if (draftKey) {
      try { localStorage.removeItem(draftKey); } catch { /* local storage is optional */ }
    }
    setSaved(true);
    if (id === null) router.replace(base + result.id + '/');
  });

  if (!form) return error ? <Alert severity="error">{error}</Alert> : <LinearProgress aria-label="در حال بارگذاری فرم" />;
  const disabled = busy || !canEdit;
  const designUnavailable = !!draft.design && !source?.designs.some(item => item.id === draft.design?.id);
  const nextDisabled = step === 0 ? !source || !draft.design || designUnavailable : step === 1 ? selected.length === 0 : step === 2 ? !prices
    || !!source && (draft.share_toman < source.share_min_toman || draft.share_toman > source.share_max_toman) : false;
  const sourcePhoto = Object.values(source?.photos ?? {})[0];
  const currentText = draft.translations[locale] ?? {};
  const direction = form.languages.find(language => language.code === locale)?.direction ?? 'rtl';
  const updateText = (key: keyof RawText, value: string) => setDraft(current => ({
    ...current, translations: { ...current.translations, [locale]: { ...current.translations[locale], [key]: value } },
  }));
  const place = (patch: Partial<Placement>) => setDraft(current => {
    const values = { ...current.placement, ...patch };
    return { ...current, placement: { ...values, x: Math.min(values.x, 100 - values.width), y: Math.min(values.y, 100 - values.height) } };
  });

  return <Stack gap={2.5}>
    <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between">
      <Typography variant="h5" component="h1">{id ? 'ویرایش محصول آماده' : 'محصول آمادهٔ جدید'}</Typography>
      <Button component={Link} href={base}>بازگشت به فهرست</Button>
    </Stack>
    <Paper variant="outlined" sx={{ p: { xs: 2, sm: 3 } }}>
      <Stepper activeStep={step} alternativeLabel sx={{ display: { xs: 'none', sm: 'flex' }, mb: 3 }} aria-label="مراحل ساخت محصول">
        {steps.map(label => <Step key={label}><StepLabel>{label}</StepLabel></Step>)}
      </Stepper>
      <Stack gap={1} sx={{ display: { xs: 'flex', sm: 'none' }, mb: 2 }}>
        <Typography variant="body2">مرحلهٔ {number.format(step + 1)} از ۴ · {steps[step]}</Typography>
        <LinearProgress variant="determinate" value={(step + 1) * 25} aria-label="پیشرفت ساخت محصول" />
      </Stack>
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {saved && <Alert severity="success" sx={{ mb: 2 }}>محصول ذخیره شد.</Alert>}
      {step === 0 && <Stack gap={2}>
        <TextField select label="کالای خام" value={draft.raw_id ?? ''} disabled={disabled}
          onChange={event => {
            setSource(undefined);
            set({ raw_id: Number(event.target.value) || null, design: null, variant_ids: [], overrides: [], cover_color: null, attributes: [] });
          }} helperText="رنگ، سایز و قیمت پایه از همین کالا می‌آیند.">
          <MenuItem value="">یک کالا انتخاب کنید</MenuItem>
          {form.models.map(model => <MenuItem value={model.id} key={model.id}>{model.name}</MenuItem>)}
        </TextField>
        {!form.models.length && <Alert severity="info" action={<Button component={Link} href={PageUrls.WebsiteDashboard.CatalogRawProducts}>کالاهای خام</Button>}>
          یک کالای خام منتشرشده با نوعِ استودیوی تنظیم‌شده لازم است.
        </Alert>}
        {draft.raw_id && !source && <LinearProgress aria-label="در حال دریافت طرح‌های کالا" />}
        {source && <>
          <TextField select label="طرح" value={draft.design?.id ?? ''} disabled={disabled} onChange={event => {
            const design = source.designs.find(item => item.id === Number(event.target.value)) ?? null;
            set({ design, share_toman: design?.review_share_toman ?? source.share_min_toman });
          }} {...hint('design_version_id')}>
            <MenuItem value="">انتخاب طرح</MenuItem>
            {draft.design && !source.designs.some(item => item.id === draft.design?.id) && <MenuItem value={draft.design.id}>{draft.design.original_name}</MenuItem>}
            {source.designs.filter(item => item.review_status !== 'rejected').map(item =>
              <MenuItem value={item.id} key={item.id}>{item.original_name} · {source.designers.find(owner => owner.id === item.designer_id)?.name}</MenuItem>)}
          </TextField>
          <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
            <TextField select label="طراح فایل تازه" size="small" value={designer} disabled={disabled} onChange={event => setDesigner(event.target.value)} sx={{ minWidth: 200 }}>
              <MenuItem value="">انتخاب طراح</MenuItem>
              {source.designers.map(owner => <MenuItem value={String(owner.id)} key={owner.id}>{owner.name}</MenuItem>)}
            </TextField>
            <Button component="label" variant="outlined" disabled={disabled || !designer}>
              بارگذاری طرح
              <input hidden type="file" accept=".png,.jpg,.jpeg,.webp" onChange={event => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (!file || !draft.raw_id) return;
                const rawId = draft.raw_id;
                void run(async () => {
                  const design = await readyCatalogService.uploadDesign(rawId, Number(designer), file);
                  setSource(value => value && ({ ...value, designs: [design, ...value.designs] }));
                  set({ design, share_toman: source.share_min_toman });
                });
              }} />
            </Button>
            {draft.design && hasPermission(user?.permissions, 'designers.designs.view') && (
              <Button component={Link} href={catalogDesignPage(draft.design.design_id, draft.design.id)} disabled={busy}>بررسی طرح</Button>
            )}
          </Stack>
          {draft.design && <Chip sx={{ alignSelf: 'start' }} size="small" label={designStatusLabels[draft.design.review_status ?? 'pending_review']} />}
          {draft.design && designUnavailable && <Alert severity="warning">این طرح برای کالای انتخاب‌شده در دسترس نیست.</Alert>}
          <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'minmax(0, 1fr) minmax(0, 1fr)' }, gap: 2.5 }}>
            <Preview photo={sourcePhoto} design={designImage} placement={draft.placement} onPlace={disabled ? undefined : place} />
            <Stack gap={1}>
              <Typography variant="body2">طرح را روی عکس بکشید یا موقعیت و اندازه را تنظیم کنید.</Typography>
              {([['x', 'فاصله از چپ'], ['y', 'فاصله از بالا'], ['width', 'عرض طرح'], ['height', 'ارتفاع طرح']] as const).map(([key, label]) => (
                <Box key={key} dir="ltr"><Typography variant="caption" dir="rtl">{label}</Typography>
                  <Slider size="small" min={key === 'width' || key === 'height' ? 5 : 0}
                    max={key === 'x' ? 100 - draft.placement.width : key === 'y' ? 100 - draft.placement.height : 100}
                    disabled={disabled} value={draft.placement[key]} aria-label={label} valueLabelDisplay="auto"
                    onChange={(_, value) => place({ [key]: Number(value) })} /></Box>
              ))}
            </Stack>
          </Box>
        </>}
      </Stack>}
      {step === 1 && source && <Stack gap={2}>
        <Typography variant="body2" color="text.secondary">با انتخاب هر رنگ، همهٔ سایزهای همان رنگ اضافه می‌شوند. می‌توانید سایزی را بردارید.</Typography>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 200px), 1fr))', gap: 1.5 }}>
          {colors.map(color => {
            const group = source.variants.filter(row => row.color_key === color);
            const included = group.filter(row => draft.variant_ids.includes(row.id));
            const active = included.length > 0;
            const swatch = source.colors.find(item => item.key === color)?.swatch;
            const override = draft.overrides.find(entry => entry.color_key === color)?.file;
            return <Paper variant="outlined" sx={{ p: 1.5 }} key={color ?? 'base'}><Stack gap={1}>
              <FormControlLabel label={<Stack direction="row" gap={1} alignItems="center">
                {swatch && <Box sx={{ width: 18, height: 18, border: '1px solid', borderColor: 'divider', borderRadius: '50%', bgcolor: swatch }} />}
                {colorLabel(color)}
              </Stack>} control={<Checkbox checked={active} indeterminate={active && included.length < group.length} disabled={disabled}
                onChange={event => set({ variant_ids: toggleReadyColor(draft.variant_ids, source.variants, color, event.target.checked) })} />} />
              {active && <>
                <Stack direction="row" gap={0.75} flexWrap="wrap">
                  {[...new Set(group.map(row => row.size_key))].map(size => {
                    const ids = group.filter(row => row.size_key === size).map(row => row.id);
                    const checked = ids.some(id => draft.variant_ids.includes(id));
                    return <Button key={size ?? 'default'} size="small" dir="ltr" disabled={disabled} aria-pressed={checked}
                      variant={checked ? 'contained' : 'outlined'}
                      onClick={() => set({ variant_ids: checked ? draft.variant_ids.filter(id => !ids.includes(id)) : [...new Set([...draft.variant_ids, ...ids])] })}>
                      {source.sizes.find(item => item.key === size)?.labels.en ?? 'بدون سایز'}
                    </Button>;
                  })}
                </Stack>
                <Preview photo={source.photos[color ?? '']} design={designImage} placement={draft.placement} override={override} />
                <Stack direction="row" gap={1} flexWrap="wrap">
                  <Button size="small" disabled={disabled} onClick={() => setPicker(color)}>{override ? 'تغییر عکس' : 'انتخاب عکس جایگزین'}</Button>
                  {override && <Button size="small" color="error" disabled={disabled}
                    onClick={() => set({ overrides: draft.overrides.filter(entry => entry.color_key !== color) })}>برداشتن عکس</Button>}
                </Stack>
              </>}
            </Stack></Paper>;
          })}
        </Box>
      </Stack>}
      {step === 2 && source && <Stack gap={2}>
        <TextField label="قیمت پایه (تومان)" value={selected.length ? number.format(Math.min(...selected.map(row => row.price_toman))) : '—'}
          slotProps={{ input: { readOnly: true } }} helperText="کمترین قیمت پایه در ترکیب‌های انتخاب‌شده از کالای خام." />
        {hasTable ? <Typography>درآمد خالص تسویهٔ طراح · {number.format(selected[0].estimate?.design ?? 0)} تومان</Typography> :
        <TextField label="سهم طراح (تومان)" type="number" disabled={disabled} value={draft.share_toman}
          onChange={event => set({ share_toman: Number(event.target.value) })} error={nextDisabled}
          helperText={'از ' + number.format(source.share_min_toman) + ' تا ' + number.format(source.share_max_toman) + ' تومان'} />}
        <TextField label="تخفیف اختیاری (درصد)" type="number" disabled={disabled} value={draft.discount_percent}
          slotProps={{ htmlInput: { min: 0, max: 100 } }} onChange={event => set({ discount_percent: Number(event.target.value) })} />
        {draft.discount_percent > 0 && <Stack direction={{ xs: 'column', sm: 'row' }} gap={2}>
          <TextField fullWidth type="datetime-local" label="شروع تخفیف" slotProps={{ inputLabel: { shrink: true } }} disabled={disabled}
            value={draft.discount_starts_at} onChange={event => set({ discount_starts_at: event.target.value })} {...hint('discount_starts_at')} />
          <TextField fullWidth type="datetime-local" label="پایان تخفیف" slotProps={{ inputLabel: { shrink: true } }} disabled={disabled}
            value={draft.discount_ends_at} onChange={event => set({ discount_ends_at: event.target.value })} {...hint('discount_ends_at')} />
        </Stack>}
        {prices && draft.discount_percent > 0 && <>
          <Typography>قیمت پیش از تخفیف · {number.format(prices.original)} تومان</Typography>
          <Typography>مبلغ تخفیف · {number.format(prices.original - prices.final)} تومان</Typography>
        </>}
        {prices && <Typography variant="h6">
          {draft.discount_percent ? 'قیمت نهایی در زمان تخفیف' : 'قیمت نهایی'} · {number.format(prices.final)} تومان
        </Typography>}
      </Stack>}
      {step === 3 && <Stack gap={2}>
        <Tabs value={locale} onChange={(_, value) => setLocale(value)} aria-label="زبان محصول">
          {form.languages.map(language => <Tab key={language.code} value={language.code} label={language.code === 'fa' ? 'فارسی' : language.code === 'en' ? 'English' : language.name} />)}
        </Tabs>
        <TextField label="نام محصول" value={currentText.name ?? ''} onChange={event => updateText('name', event.target.value)} dir={direction} disabled={disabled} />
        <TextField multiline minRows={3} label="توضیح محصول" value={currentText.description ?? ''} onChange={event => updateText('description', event.target.value)} dir={direction} disabled={disabled} />
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 150px), 1fr))', gap: 1.5 }}>
          {chosenColors.map(color => <Stack key={color ?? 'base'} gap={0.75}>
            <Typography variant="caption">{colorLabel(color)}</Typography>
            <Preview photo={source?.photos[color ?? '']} design={designImage} placement={draft.placement}
              override={draft.overrides.find(entry => entry.color_key === color)?.file} />
            <Button size="small" disabled={disabled} onClick={() => setPicker(color)}>تغییر عکس این رنگ</Button>
          </Stack>)}
        </Box>
        <TextField select label="عکس اصلی" value={draft.cover_color ?? ''} disabled={disabled}
          onChange={event => set({ cover_color: event.target.value || null })} helperText="یکی از پیش‌نمایش‌های رنگ‌ها را برای عکس اصلی انتخاب کنید.">
          <MenuItem value="">اولین پیش‌نمایش</MenuItem>
          {chosenColors.filter(color => color !== null).map(color => <MenuItem value={color!} key={color}>{colorLabel(color)}</MenuItem>)}
        </TextField>
        <TextField select label="وضعیت" value={draft.status} disabled={disabled} onChange={event => {
          if (draft.status === 'published' && event.target.value !== 'published' && !window.confirm('نمایش این محصول غیرفعال شود؟')) return;
          set({ status: event.target.value as ReadyDraft['status'] });
        }}>
          <MenuItem value="draft" disabled={!canPublish && draft.status === 'published'}>پیش‌نویس</MenuItem>
          <MenuItem value="published" disabled={!canPublish}>منتشرشده</MenuItem>
          <MenuItem value="inactive" disabled={!canPublish}>غیرفعال</MenuItem>
        </TextField>
        <Accordion disableGutters variant="outlined" defaultExpanded={false}>
          <AccordionSummary expandIcon={<ExpandMore />}>تنظیمات بیشتر</AccordionSummary>
          <AccordionDetails><Stack gap={2}>
            <ProductAttributeFields state={attr} changes={draft.attributes} errors={errors} disabled={disabled} onChange={attributes => set({ attributes })} />
            <TextField label="عنوان در جست‌وجو" value={currentText.seo_title ?? ''} dir={direction} disabled={disabled} onChange={event => updateText('seo_title', event.target.value)} />
            <TextField multiline label="توضیح در جست‌وجو" value={currentText.seo_description ?? ''} dir={direction} disabled={disabled} onChange={event => updateText('seo_description', event.target.value)} />
          </Stack></AccordionDetails>
        </Accordion>
      </Stack>}
      <Stack direction="row" justifyContent="space-between" gap={1} sx={{ mt: 3 }}>
        <Button onClick={() => setStep(value => value - 1)} disabled={step === 0 || busy}>مرحلهٔ قبل</Button>
        {step < 3 ? <Button variant="contained" disabled={nextDisabled || busy} onClick={() => setStep(value => value + 1)}>ادامه</Button>
          : <Button variant="contained" disabled={disabled || attr.loading || !draft.design || !selected.length} onClick={() => void save()}>{busy ? 'در حال ذخیره' : 'ذخیرهٔ محصول'}</Button>}
      </Stack>
    </Paper>
    {picker !== undefined && <RawMediaPicker kind="photo" title="عکس جایگزین پیش‌نمایش" printLimit={51200} onClose={() => setPicker(undefined)}
      onPick={file => {
        set({ overrides: [...draft.overrides.filter(entry => entry.color_key !== picker), { color_key: picker, file }] });
        setPicker(undefined);
      }} />}
  </Stack>;
}
