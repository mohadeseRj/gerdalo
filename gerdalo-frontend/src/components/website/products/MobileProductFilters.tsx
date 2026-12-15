"use client";

import { useEffect, useId, useRef, useState } from 'react';
import {
  Accordion, AccordionDetails, AccordionSummary, Box, Button, Dialog, DialogActions,
  DialogContent, DialogTitle, FormControlLabel, IconButton, Radio, RadioGroup,
  Typography, useMediaQuery, useTheme,
} from '@mui/material';
import CloseIcon from '@mui/icons-material/Close';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import SortIcon from '@mui/icons-material/Sort';
import TuneIcon from '@mui/icons-material/Tune';
import { useFormatter, useLocale, useTranslations } from 'next-intl';
import { productService } from '@/services/productService';
import type { PublicFilter } from '@/services/catalogFilterService';
import { FilterFields, listingParams, sortOptions, type Filters } from './FilterFields';

export default function MobileProductFilters({ value, definitions, total, onApply }: {
  value: Filters;
  definitions: PublicFilter[];
  total: number | undefined;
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
  const [preview, setPreview] = useState<{ query: string; count: number | null }>();
  const all = panel === 'all';
  const selectedField = definitions.find(field => field.key === panel);
  const previewQuery = listingParams(draft, definitions).toString();
  const previewNeeded = all && previewQuery !== listingParams(value, definitions).toString();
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
          if (!controller.signal.aborted) setPreview({ query: previewQuery, count: data.total });
        })
        .catch(() => {
          if (!controller.signal.aborted) setPreview({ query: previewQuery, count: null });
        });
    }, 250);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [desktop, previewNeeded, previewQuery, locale]);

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
  const fields = (field: PublicFilter) => (
    <FilterFields prefix="mobile" value={draft.values} definitions={[field]}
      onChange={values => setDraft(current => ({ ...current, values }))} />
  );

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
          borderEndStartRadius: 0, borderEndEndRadius: 0, bgcolor: 'var(--paper-0)' } },
      }}>
      <DialogTitle component="div" sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 1 }}>
        <Typography component="h2" id={`${id}-title`} variant="h6" fontWeight={800}>
          {chips.find(chip => chip.key === panel)?.label}
        </Typography>
        <IconButton autoFocus onClick={() => setPanel(null)} aria-label={t('close')} sx={{ width: 44, height: 44 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {all && definitions.map((field, index) => <Accordion key={field.key} disableGutters defaultExpanded={index === 0}
          elevation={0} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', mb: 1.5,
            bgcolor: 'var(--paper-0)', '&::before': { display: 'none' } }}
          slotProps={reducedMotion ? { transition: { timeout: 0 } } : undefined}>
          <AccordionSummary id={`${id}-${field.key}-heading`} aria-controls={`${id}-${field.key}-body`}
            expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 48 }}>
            <Typography fontWeight={700}>{field.label}</Typography>
          </AccordionSummary>
          <AccordionDetails>{fields(field)}</AccordionDetails>
        </Accordion>)}
        {selectedField && fields(selectedField)}
        {panel === 'sort' && <RadioGroup aria-labelledby={`${id}-title`} value={draft.sort}
          onChange={event => setDraft({ ...draft, sort: event.target.value })}>
          {sortOptions.map(option => <FormControlLabel key={option} value={option} control={<Radio />}
            label={t(option)} sx={{ minHeight: 44 }} />)}
        </RadioGroup>}
      </DialogContent>
      <DialogActions sx={{ gap: 1, p: 2, pb: 'max(16px, env(safe-area-inset-bottom))' }} disableSpacing>
        {all && <Button type="button" onClick={() => setDraft({ ...draft, values: {} })}
          data-testid="clear-product-filters" sx={{ minHeight: 44 }}>{t('clearAll')}</Button>}
        <Button type="button" variant="contained" onClick={submit} data-testid="apply-mobile-filters"
          sx={{ minHeight: 44, flex: 1 }}>
          <span aria-live="polite">{all && count != null ? t('showProducts', { count }) : t('apply')}</span>
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}
