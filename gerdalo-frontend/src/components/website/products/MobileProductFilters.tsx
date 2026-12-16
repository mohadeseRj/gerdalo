"use client";

import { useEffect, useId, useRef, useState } from 'react';
import {
  Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  IconButton, Radio, RadioGroup, Stack, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import SortIcon from '@mui/icons-material/Sort';
import TuneIcon from '@mui/icons-material/Tune';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { productService } from '@/services/productService';
import type { PublicFilter } from '@/services/catalogFilterService';
import { changeCategory, FilterFields, listingParams, sortOptions, type Filters } from './FilterFields';
import ProductFilterAccordion, { ClearProductFiltersButton, hasFilterValue } from './ProductFilterAccordion';

export default function MobileProductFilters({ value, definitions, total, deals, onApply }: {
  value: Filters;
  definitions: PublicFilter[];
  total: number | undefined;
  deals: boolean;
  onApply: (value: Filters) => void;
}) {
  const locale = useLocale();
  const t = useTranslations('common.products');
  const format = useFormatter();
  const theme = useTheme();
  const desktop = useMediaQuery(theme.breakpoints.up('lg'));
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)');
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const [panel, setPanel] = useState<string | null>(null);
  const [draft, setDraft] = useState(value);
  const [preview, setPreview] = useState<{ query: string; count: number | null; category: Filters['values'][string]; facets?: PublicFilter[] }>();
  const all = panel === 'all';
  const selectedField = definitions.find(field => field.key === panel);
  const draftCategory = draft.values.category_id || '';
  const previewQuery = listingParams(draft, deals).toString();
  const previewNeeded = all && previewQuery !== listingParams(value, deals).toString();
  const draftFields = previewNeeded && preview?.category === draftCategory && preview.facets
    ? preview.facets
    : definitions.filter(field => field.scope !== 'category' || draftCategory === (value.values.category_id || ''));
  const chips = [
    ...(definitions.length ? [{ key: 'all', label: t('filters') }] : []),
    { key: 'sort', label: t('sort') },
    ...definitions,
  ];

  useEffect(() => {
    if (desktop) setPanel(null);
  }, [desktop]);

  useEffect(() => {
    if (!previewNeeded || desktop) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      productService.list(new URLSearchParams(previewQuery), controller.signal, locale)
        .then(data => {
          if (!controller.signal.aborted) setPreview({ query: previewQuery, count: data.total, category: draftCategory, facets: data.facets });
        })
        .catch(() => {
          if (!controller.signal.aborted) setPreview(current => ({
            query: previewQuery, count: null, category: draftCategory, facets: current?.category === draftCategory ? current.facets : undefined,
          }));
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [desktop, previewNeeded, previewQuery, draftCategory, locale]);

  const selectionCount = (key: string) => {
    const selected = value.values[key];
    return Array.isArray(selected) ? selected.length : Number(Boolean(selected?.trim()));
  };
  const active = (key: string) => key === 'all'
    ? definitions.filter(field => selectionCount(field.key) > 0).length
    : selectionCount(key);
  const count = previewNeeded ? (preview?.query === previewQuery ? preview.count : undefined) : total;
  const submit = () => {
    onApply(draft);
    setPanel(null);
  };
  const changeValues = (values: Filters['values']) => setDraft(current => ({
    ...current, values: changeCategory(current.values, values, [...definitions, ...draftFields]),
  }));

  return <>
    <Box data-testid="product-mobile-controls" sx={{ display: { xs: 'flex', lg: 'none' },
      gap: 1, overflowX: 'auto', overscrollBehaviorInline: 'contain', py: 1, px: 0.5, mb: 1 }}>
      {chips.map(({ key, label }) => {
        const count = active(key);
        const Icon = key === 'all' ? TuneIcon : key === 'sort' ? SortIcon : null;
        const selected = Boolean(count) || (key === 'sort' && value.sort !== 'newest');
        return <Button key={key} type="button" variant="outlined" data-filter-panel={key}
          aria-haspopup="dialog" aria-expanded={panel === key} aria-controls={panel === key ? id : undefined}
          onClick={event => {
            trigger.current = event.currentTarget;
            setDraft(value);
            setPreview(undefined);
            setPanel(key);
          }}
          sx={{ flexShrink: 0, minWidth: 44, minHeight: 44, borderRadius: 'var(--radius-pill)', whiteSpace: 'nowrap',
            color: 'var(--ink-900)', borderColor: selected ? 'var(--yellow-700)' : 'var(--line)',
            bgcolor: selected ? 'var(--yellow-100)' : 'var(--paper-0)' }}>
          {Icon && <Icon fontSize="small" />}
          {label}
          {count > 0 && <Box component="span" data-active-count={count}
            sx={{ px: 0.75, borderRadius: 'var(--radius-pill)', bgcolor: 'var(--paper-0)' }}>
            {format.number(count)}
          </Box>}
        </Button>;
      })}
    </Box>
    <Dialog open={panel !== null && !desktop} onClose={() => setPanel(null)}
      aria-labelledby={`${id}-title`} fullWidth maxWidth="sm" disableRestoreFocus
      transitionDuration={reducedMotion ? 0 : undefined}
      slotProps={{
        transition: { onExited: () => trigger.current?.focus({ preventScroll: true }) },
        container: { sx: { alignItems: 'flex-end' } },
        paper: { id, sx: { m: 0, width: '100%', height: all ? '85dvh' : '50dvh', maxHeight: '100dvh',
          borderStartStartRadius: 'var(--radius-lg)', borderStartEndRadius: 'var(--radius-lg)',
          borderEndStartRadius: 0, borderEndEndRadius: 0, bgcolor: all ? 'background.paper' : 'var(--paper-0)' } },
      }}>
      <DialogTitle component="div" sx={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1,
        ...(all ? { px: 3, pb: 1 } : {}),
      }}>
        <Typography component="h2" id={`${id}-title`} variant="h6" fontWeight={800}>
          {chips.find(chip => chip.key === panel)?.label}
        </Typography>
        <Stack direction="row" sx={{ alignItems: 'center', gap: 0.5 }}>
          {all && <ClearProductFiltersButton testId="clear-product-filters"
            disabled={!Object.values(draft.values).some(hasFilterValue)} onClick={() => changeValues({})} />}
          <IconButton autoFocus onClick={() => setPanel(null)} aria-label={t('close')} sx={{ width: 44, height: 44 }}>
            <CloseIcon />
          </IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers={!all} sx={all ? { px: 3, pt: 0 } : undefined}>
        {all && draftFields.map((field, index) => <ProductFilterAccordion key={field.key} field={field}
          prefix="mobile" values={draft.values} onChange={changeValues} defaultExpanded={index === 0} reducedMotion={reducedMotion} />)}
        {selectedField && <FilterFields prefix="mobile" value={draft.values} definitions={[selectedField]} onChange={changeValues} />}
        {panel === 'sort' && <RadioGroup aria-labelledby={`${id}-title`} value={draft.sort}
          onChange={event => setDraft({ ...draft, sort: event.target.value })}>
          {sortOptions.map(option => <FormControlLabel key={option} value={option} control={<Radio />}
            label={t(option)} sx={{ minHeight: 44 }} />)}
        </RadioGroup>}
      </DialogContent>
      <DialogActions sx={{
        p: 2, pb: 'max(16px, env(safe-area-inset-bottom))',
        ...(all ? { px: 3, borderTop: '1px solid', borderColor: 'divider' } : {}),
      }} disableSpacing>
        <Button type="button" variant="contained" onClick={submit} data-testid="apply-mobile-filters"
          sx={{ minHeight: 44, flex: 1 }}>
          <span aria-live="polite">{all && count != null ? t('showProducts', { count }) : t('apply')}</span>
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}
