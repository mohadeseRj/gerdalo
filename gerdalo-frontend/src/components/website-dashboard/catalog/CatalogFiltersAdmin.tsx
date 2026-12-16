'use client';

import { useEffect, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Checkbox, Chip, FormControlLabel,
  FormGroup, FormLabel, LinearProgress, Paper, Stack, Tab, Tabs, TextField, ToggleButton, Typography,
} from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import TaxonomyLookup from '@/components/catalog/TaxonomyLookup';
import { ApiError } from '@/lib/api-client';
import {
  catalogFilterService, filterSections, filterSources, type FilterDefinition, type FilterLabels,
  type FilterOption, type FilterSettings, type FilterSource, type PaletteColor,
} from '@/services/catalogFilterService';
import CategoryFilterLibrary from './CategoryFilterLibrary';
import CatalogAttributeLanguage from '@/components/catalog/CatalogAttributeLanguage';

function createKey() {
  return 'f_' + Array.from(crypto.getRandomValues(new Uint32Array(2)), part => part.toString(16).padStart(8, '0')).join('');
}

function LabelFields({ value, onChange, disabled, errors }: {
  value: FilterLabels;
  onChange: (labels: FilterLabels) => void;
  disabled: boolean;
  errors: { fa?: string[]; en?: string[] };
}) {
  const t = useTranslations('common.filterConfiguration');
  return <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
    {(['fa', 'en'] as const).map(locale => <TextField key={locale} fullWidth disabled={disabled}
      label={t(locale)} value={value[locale] ?? ''} error={Boolean(errors[locale])} helperText={errors[locale]?.[0]}
      slotProps={{ htmlInput: { dir: locale === 'fa' ? 'rtl' : 'ltr', maxLength: 80 } }}
      onChange={event => onChange({ ...value, [locale]: event.target.value })} />)}
  </Stack>;
}

function OptionEditor({ option, products, onChange, onProduct, onRemove, disabled, errors, error }: {
  option: FilterOption;
  products: Record<number, string>;
  onChange: (option: FilterOption) => void;
  onProduct: (id: number, name: string) => void;
  onRemove: () => void;
  disabled: boolean;
  error?: string;
  errors: { fa?: string[]; en?: string[] };
}) {
  const t = useTranslations('common.filterConfiguration');
  return <Paper variant="outlined" sx={{ p: 2 }}>
    <Stack spacing={2}>
      {error && <Alert severity="error">{error}</Alert>}
      <LabelFields value={option.labels} onChange={labels => onChange({ ...option, labels })} disabled={disabled} errors={errors} />
      <Stack direction="row" flexWrap="wrap" gap={1}>
        {option.product_ids.map(id => <Chip key={id} label={products[id] ?? String(id)}
          onDelete={disabled ? undefined : () => onChange({ ...option, product_ids: option.product_ids.filter(product => product !== id) })} />)}
      </Stack>
      <Accordion variant="outlined" disableGutters slotProps={{ transition: { unmountOnExit: true } }}>
        <AccordionSummary expandIcon={<ExpandMoreIcon />}>{t('selectProducts', { count: option.product_ids.length })}</AccordionSummary>
        <AccordionDetails>
          <TaxonomyLookup label={t('searchProducts')} load={catalogFilterService.products} name={product => product.name}
            disabled={disabled || option.product_ids.length >= 250} exclude={option.product_ids} onSelect={product => {
              onProduct(product.id, product.name);
              onChange({ ...option, product_ids: [...option.product_ids, product.id] });
            }} />
          {option.product_ids.length >= 250 && <Typography>{t('productLimit')}</Typography>}
        </AccordionDetails>
      </Accordion>
      <Button sx={{ alignSelf: 'start' }} color="error" disabled={disabled} onClick={onRemove}>{t('removeOption')}</Button>
    </Stack>
  </Paper>;
}

function PaletteEditor({ palette, value, onChange, disabled, error }: {
  palette: PaletteColor[];
  value: string[] | undefined;
  onChange: (value: string[] | undefined) => void;
  disabled: boolean;
  error?: string;
}) {
  const t = useTranslations('common.filterConfiguration');
  const locale = useLocale() === 'fa' ? 'fa' : 'en';
  const selected = value ?? [];
  const toggle = (key: string) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    onChange(palette.filter(color => next.has(color.key)).map(color => color.key));
  };
  return <Stack spacing={1}>
    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap" justifyContent="space-between">
      <Typography component="h3" variant="subtitle1">{t('paletteTitle')}</Typography>
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button size="small" type="button" disabled={disabled || selected.length === 0} onClick={() => onChange([])}>
          {t('clearPalette')}
        </Button>
        {value !== undefined && <Button size="small" type="button" disabled={disabled} onClick={() => onChange(undefined)}>
          {t('resetPalette')}
        </Button>}
      </Stack>
    </Stack>
    <Box role="group" aria-label={t('paletteTitle')}
      sx={{
        display: 'flex', flexWrap: 'wrap', gap: 1,
        '& .MuiToggleButton-root': {
          m: 0, minHeight: 44, p: '11px', gap: 0.75, border: '1px solid', borderColor: 'divider', borderRadius: 2,
          textTransform: 'none',
          '&.Mui-selected': {
            p: '10px', borderWidth: 2, borderColor: 'primary.main', color: 'action.active', bgcolor: 'transparent',
            '&:hover': { bgcolor: 'action.hover' },
          },
        },
      }}>
      {palette.map(color => <ToggleButton key={color.key} value={color.key} type="button" disabled={disabled}
        selected={selected.includes(color.key)} onChange={() => toggle(color.key)}>
        <Box component="span" aria-hidden="true" sx={{
          width: 18, height: 18, borderRadius: '50%', border: '1px solid', borderColor: 'divider',
          bgcolor: color.swatch,
        }} />
        {color.labels[locale]}
      </ToggleButton>)}
    </Box>
    {value === undefined && <Typography variant="body2" color="text.secondary">{t('automaticPalette')}</Typography>}
    {error && <Alert severity="error" data-filter-error tabIndex={-1}>{error}</Alert>}
  </Stack>;
}

export default function CatalogFiltersAdmin() {
  const t = useTranslations('common.catalogAttributes');
  const [tab, setTab] = useState<'library' | 'sections'>('library');
  return <Stack spacing={2}>
    <Tabs value={tab} onChange={(_, value) => setTab(value)} aria-label={t('libraryTabs')}>
      <Tab id="catalog-library-tab" aria-controls="catalog-library-panel" value="library" label={t('library')} />
      <Tab id="catalog-sections-tab" aria-controls="catalog-sections-panel" value="sections" label={t('sectionFilters')} />
    </Tabs>
    <Box role="tabpanel" id="catalog-library-panel" aria-labelledby="catalog-library-tab" hidden={tab !== 'library'}>
      <CatalogAttributeLanguage><CategoryFilterLibrary /></CatalogAttributeLanguage>
    </Box>
    <Box role="tabpanel" id="catalog-sections-panel" aria-labelledby="catalog-sections-tab" hidden={tab !== 'sections'}>
      <SectionFilterConfiguration />
    </Box>
  </Stack>;
}

function SectionFilterConfiguration() {
  const t = useTranslations('common.filterConfiguration');
  const formRef = useRef<HTMLFormElement>(null);
  const [settings, setSettings] = useState<FilterSettings>();
  const [filters, setFilters] = useState<FilterDefinition[]>([]);
  const [products, setProducts] = useState<Record<number, string>>({});
  const [revision, setRevision] = useState(0);
  const [loadError, setLoadError] = useState('');
  const [status, setStatus] = useState('');
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const dirty = Boolean(settings && JSON.stringify(filters) !== JSON.stringify(settings.filters));

  useEffect(() => {
    const controller = new AbortController();
    catalogFilterService.read(controller.signal).then(data => {
      if (controller.signal.aborted) return;
      setSettings(data);
      setFilters(data.filters);
      setProducts(data.products);
    }).catch(error => {
      if (!controller.signal.aborted) setLoadError(error instanceof ApiError && error.status === 403 ? 'forbidden' : 'loadError');
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    if (status === 'validationError') formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-filter-error]')?.focus();
  }, [status, errors]);

  const edit = (next: FilterDefinition[]) => {
    setFilters(next);
    setSaved(false);
    setStatus('');
    setErrors({});
  };
  const change = (index: number, next: FilterDefinition) => edit(filters.map((filter, i) => i === index ? next : filter));
  const move = (from: number, to: number) => {
    const next = [...filters];
    [next[from], next[to]] = [next[to], next[from]];
    edit(next);
  };
  const save = async () => {
    if (!settings || saving || !dirty) return;
    const submitted = filters.map(filter => filter.source === 'custom' ? filter : { ...filter, options: [] });
    const validation: Record<string, string[]> = {};
    const validateLabels = (path: string, labels: FilterLabels) => {
      if (!labels.fa?.trim() && !labels.en?.trim()) validation[path + '.fa'] = [t('labelRequired')];
    };
    submitted.forEach((filter, index) => {
      const path = `filters.${index}`;
      validateLabels(path + '.labels', filter.labels);
      if (filter.source === 'custom' && filter.options.length === 0) validation[path + '.options'] = [t('optionRequired')];
      if (filter.source === 'color' && filter.color_keys?.length === 0) validation[path + '.color_keys'] = [t('paletteRequired')];
      filter.options.forEach((option, optionIndex) => validateLabels(`${path}.options.${optionIndex}.labels`, option.labels));
    });
    setErrors(validation);
    if (Object.keys(validation).length > 0) {
      setStatus('validationError');
      return;
    }
    setSaving(true);
    setStatus('');
    try {
      const result = await catalogFilterService.save(settings.version, submitted);
      setSettings(result);
      setFilters(result.filters);
      setProducts(result.products);
      setSaved(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 422) {
        setErrors(error.errors ?? {});
        setStatus('validationError');
      } else {
        setStatus(error instanceof ApiError && error.status === 409 ? 'conflict' : 'saveError');
      }
    } finally {
      setSaving(false);
    }
  };

  if (loadError) return <Alert severity="error" action={loadError === 'forbidden' ? undefined :
    <Button onClick={() => { setLoadError(''); setRevision(value => value + 1); }}>{t('retry')}</Button>}>{t(loadError)}</Alert>;
  if (!settings) return <LinearProgress aria-label={t('loading')} />;

  return <Stack component="form" ref={formRef} spacing={2} onSubmit={event => { event.preventDefault(); void save(); }}>
    <Typography color="text.secondary">{t('description')}</Typography>
    {filters.map((filter, index) => {
      const base = `filters.${index}`;
      const setOptions = (options: FilterOption[]) => change(index, { ...filter, options });
      return <Paper variant="outlined" key={filter.key} sx={{ p: { xs: 2, sm: 3 } }}>
        <Stack spacing={2}>
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={1} flexWrap="wrap">
            <Typography component="h2" variant="h6">{filter.labels.fa || filter.labels.en || t('newFilter')}</Typography>
            <Stack direction="row" flexWrap="wrap">
              <Button disabled={saving || index === 0} onClick={() => move(index, index - 1)}>{t('up')}</Button>
              <Button disabled={saving || index === filters.length - 1} onClick={() => move(index, index + 1)}>{t('down')}</Button>
              <Button disabled={saving} color="error" onClick={() => edit(filters.filter(item => item.key !== filter.key))}>{t('removeFilter')}</Button>
            </Stack>
          </Stack>
          {(errors[base] || errors[base + '.key']) && <Alert severity="error">{(errors[base] ?? errors[base + '.key'])[0]}</Alert>}
          <LabelFields value={filter.labels} onChange={labels => change(index, { ...filter, labels })} disabled={saving}
            errors={{ fa: errors[base + '.labels.fa'], en: errors[base + '.labels.en'] }} />
          <TextField select label={t('source')} value={filter.source} disabled={saving || filter.key === 'category_id' || filter.key === 'type'}
            error={Boolean(errors[base + '.source'])} helperText={errors[base + '.source']?.[0]} slotProps={{ select: { native: true } }}
            onChange={event => {
              const source = event.target.value as FilterSource;
              change(index, { ...filter, source, ...(source === 'color' && { color_keys: filter.color_keys ?? [] }) });
            }}>
            {filterSources.map(source => <option key={source} value={source}>{t(`sources.${source}`)}</option>)}
          </TextField>
          {filter.source === 'color' && <PaletteEditor palette={settings.color_palette} value={filter.color_keys}
            onChange={color_keys => change(index, { ...filter, color_keys })} disabled={saving}
            error={Object.entries(errors).find(([key]) => key === base + '.color_keys' || key.startsWith(base + '.color_keys.'))?.[1][0]} />}
          <FormGroup row>
            <FormLabel component="legend" sx={{ width: '100%' }}>{t('sections')}</FormLabel>
            {filterSections.map(section => <FormControlLabel key={section} label={t(`destinations.${section}`)}
              control={<Checkbox disabled={saving} checked={filter.sections.includes(section)}
                onChange={event => change(index, { ...filter, sections: event.target.checked
                  ? [...filter.sections, section] : filter.sections.filter(selected => selected !== section) })} />} />)}
          </FormGroup>
          {errors[base + '.sections'] && <Alert severity="error">{errors[base + '.sections'][0]}</Alert>}
          {filter.source === 'custom' && <>
            <Typography component="h3" variant="subtitle1">{t('options')}</Typography>
            {filter.options.map((option, optionIndex) => {
              const optionPath = `${base}.options.${optionIndex}`;
              const optionError = Object.entries(errors).find(([key]) =>
                key === optionPath || key === optionPath + '.key' || key.startsWith(optionPath + '.product_ids'),
              )?.[1][0];
              return <OptionEditor key={option.key} option={option} products={products} disabled={saving}
                errors={{ fa: errors[optionPath + '.labels.fa'], en: errors[optionPath + '.labels.en'] }}
                error={optionError}
                onProduct={(id, name) => setProducts(current => ({ ...current, [id]: name }))}
                onRemove={() => setOptions(filter.options.filter(item => item.key !== option.key))}
                onChange={next => setOptions(filter.options.map(item => item.key === option.key ? next : item))} />;
            })}
            {errors[base + '.options'] && <Alert severity="error" data-filter-error tabIndex={-1}>{filter.options.length === 0 ? t('optionRequired') : errors[base + '.options'][0]}</Alert>}
            <Button sx={{ alignSelf: 'start' }} variant="outlined" disabled={saving || filter.options.length >= 25}
              onClick={() => setOptions([...filter.options, { key: createKey(), labels: { fa: '', en: '' }, product_ids: [] }])}>
              {t('addOption')}
            </Button>
          </>}
        </Stack>
      </Paper>;
    })}
    {status && <Alert severity="error" role="alert">
      {errors.filters?.[0] ?? errors.version?.[0] ?? t(status)}
    </Alert>}
    {saved && <Alert severity="success" role="status">{t('saved')}</Alert>}
    <Stack direction="row" flexWrap="wrap" gap={1}>
      <Button variant="outlined" disabled={saving || filters.length >= 20} onClick={() => edit([...filters, {
        key: createKey(), source: 'custom', labels: { fa: '', en: '' }, sections: [],
        options: [{ key: createKey(), labels: { fa: '', en: '' }, product_ids: [] }],
      }])}>{t('addFilter')}</Button>
      <Button variant="contained" type="submit" disabled={!dirty || saving}>{t(saving ? 'saving' : 'save')}</Button>
    </Stack>
  </Stack>;
}
