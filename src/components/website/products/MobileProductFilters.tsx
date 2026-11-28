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
import { productService, type Category } from '@/services/productService';
import { FilterFields, sortOptions, type Filters } from './FilterFields';

const filterKeys = ['type', 'category_id'] as const;
const chipKeys = ['all', 'sort', ...filterKeys] as const;
const labelKeys = { all: 'filters', sort: 'sort', type: 'type', category_id: 'category' } as const;
type Panel = typeof chipKeys[number];

export default function MobileProductFilters({ value, categories, total, onApply }: {
  value: Filters;
  categories: Category[];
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
  const [panel, setPanel] = useState<Panel | null>(null);
  const [draft, setDraft] = useState(value);
  const [preview, setPreview] = useState<{ query: string; count: number | null }>();
  const all = panel === 'all';
  const query = new URLSearchParams({ page: '1' });
  for (const [key, entry] of Object.entries(draft)) {
    const filter = key === 'type' ? entry.trim() : entry;
    if (filter) query.set(key, filter);
  }
  const previewQuery = query.toString();
  const previewNeeded = all && filterKeys.some(key => draft[key] !== value[key]);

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

  const counts = { type: Number(Boolean(value.type)), category_id: Number(Boolean(value.category_id)) };
  const active = { ...counts, all: counts.type + counts.category_id, sort: 0 };
  const count = previewNeeded ? (preview?.query === previewQuery ? preview.count : undefined) : total;
  const submit = () => {
    onApply({ ...draft, type: draft.type.trim() });
    setPanel(null);
  };
  const fields = (key: typeof filterKeys[number]) => (
    <FilterFields only={key} prefix="mobile" value={draft} categories={categories} onChange={setDraft} />
  );

  return <>
    <Box data-testid="product-mobile-controls" sx={{ display: { xs: 'flex', lg: 'none' },
      gap: 1, overflowX: 'auto', overscrollBehaviorInline: 'contain', py: 1, px: 0.5, mb: 1 }}>
      {chipKeys.map(key => {
        const Icon = key === 'all' ? TuneIcon : key === 'sort' ? SortIcon : null;
        const selected = Boolean(active[key]) || (key === 'sort' && value.sort !== 'newest');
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
          {t(labelKeys[key])}
          {active[key] > 0 && <Box component="span" data-active-count={active[key]}
            sx={{ px: 0.75, borderRadius: 'var(--radius-pill)', bgcolor: 'var(--paper-0)' }}>
            {format.number(active[key])}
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
          {panel && t(labelKeys[panel])}
        </Typography>
        <IconButton autoFocus onClick={() => setPanel(null)} aria-label={t('close')} sx={{ width: 44, height: 44 }}>
          <CloseIcon />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers>
        {all && filterKeys.map((key, index) => <Accordion key={key} disableGutters defaultExpanded={index === 0}
          elevation={0} sx={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-md)', mb: 1.5,
            bgcolor: 'var(--paper-0)', '&::before': { display: 'none' } }}
          slotProps={reducedMotion ? { transition: { timeout: 0 } } : undefined}>
          <AccordionSummary id={`${id}-${key}-heading`} aria-controls={`${id}-${key}-body`}
            expandIcon={<ExpandMoreIcon />} sx={{ minHeight: 48 }}>
            <Typography fontWeight={700}>{t(labelKeys[key])}</Typography>
          </AccordionSummary>
          <AccordionDetails>{fields(key)}</AccordionDetails>
        </Accordion>)}
        {(panel === 'type' || panel === 'category_id') && fields(panel)}
        {panel === 'sort' && <RadioGroup aria-labelledby={`${id}-title`} value={draft.sort}
          onChange={event => setDraft({ ...draft, sort: event.target.value })}>
          {sortOptions.map(option => <FormControlLabel key={option} value={option} control={<Radio />}
            label={t(option)} sx={{ minHeight: 44 }} />)}
        </RadioGroup>}
      </DialogContent>
      <DialogActions sx={{ gap: 1, p: 2, pb: 'max(16px, env(safe-area-inset-bottom))' }} disableSpacing>
        {all && <Button type="button" onClick={() => setDraft({ ...draft, type: '', category_id: '' })}
          data-testid="clear-product-filters" sx={{ minHeight: 44 }}>{t('clearAll')}</Button>}
        <Button type="button" variant="contained" onClick={submit} data-testid="apply-mobile-filters"
          sx={{ minHeight: 44, flex: 1 }}>
          <span aria-live="polite">{all && count != null ? t('showProducts', { count }) : t('apply')}</span>
        </Button>
      </DialogActions>
    </Dialog>
  </>;
}
