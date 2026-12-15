"use client";

import { useId } from 'react';
import { useTranslations } from 'next-intl';
import {
  Accordion, AccordionDetails, AccordionSummary, Box, ButtonBase, Stack, Typography,
} from '@mui/material';
import type { Theme } from '@mui/material/styles';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import type { FilterValues, PublicFilter } from '@/services/catalogFilterService';
import { FilterFields } from './FilterFields';

const filterAccent = (theme: Theme) => theme.palette.mode === 'dark' ? '#8dbbfb' : '#1c63bd';

export function hasFilterValue(value: string | string[] | undefined) {
  return Array.isArray(value) ? value.length > 0 : Boolean(value?.trim());
}

export function ClearProductFiltersButton({ disabled, onClick, testId }: {
  disabled: boolean;
  onClick: () => void;
  testId?: string;
}) {
  const t = useTranslations('common.products');

  return <ButtonBase type="button" disabled={disabled} onClick={onClick} data-testid={testId}
    sx={theme => ({
      px: 0.75, minHeight: 40, typography: 'body2', fontWeight: 700, color: filterAccent(theme),
      '&:hover': { textDecoration: 'underline' },
      '&.Mui-disabled': { color: 'text.disabled' },
      '&.Mui-focusVisible': { outline: '2px solid currentColor' },
    })}>
    {t('clearAll')}
  </ButtonBase>;
}

export default function ProductFilterAccordion({ field, values, onChange, prefix, defaultExpanded, reducedMotion }: {
  field: PublicFilter;
  values: FilterValues;
  onChange: (values: FilterValues) => void;
  prefix?: 'desktop' | 'mobile';
  defaultExpanded: boolean;
  reducedMotion: boolean;
}) {
  const id = useId();
  const headingId = `${id}-heading`;

  return <Accordion defaultExpanded={defaultExpanded} disableGutters square variant="elevation" elevation={0}
    sx={{
      bgcolor: 'transparent', border: 0, borderBlockEnd: '1px solid', borderColor: 'divider',
      borderRadius: '0 !important',
      '&:not(:last-of-type)': { mb: 0 },
      '&::before': { display: 'none' },
    }}
    slotProps={reducedMotion ? { transition: { timeout: 0 } } : undefined}>
    <AccordionSummary id={headingId} aria-controls={`${id}-body`} expandIcon={<ExpandMoreIcon fontSize="small" />}
      sx={theme => ({
        bgcolor: 'transparent', paddingInline: 0, minHeight: 64, gap: 1.5,
        '&.Mui-expanded': { bgcolor: 'transparent', borderBottom: 0 },
        '&:hover': { bgcolor: 'action.hover' },
        '& .MuiAccordionSummary-expandIconWrapper': { color: 'text.disabled' },
        '&.Mui-focusVisible': { bgcolor: 'transparent', outline: `2px solid ${filterAccent(theme)}`, outlineOffset: -2 },
      })}>
      <Stack component="span" direction="row" sx={{ alignItems: 'center', gap: 1, minWidth: 0 }}>
        <Typography component="span" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>{field.label}</Typography>
        {hasFilterValue(values[field.key]) && <Box component="span" aria-hidden="true"
          sx={theme => ({ width: 5, height: 5, flexShrink: 0, borderRadius: '50%', bgcolor: filterAccent(theme) })} />}
      </Stack>
    </AccordionSummary>
    <AccordionDetails sx={{ bgcolor: 'transparent', p: 0, pb: 2 }}>
      <FilterFields prefix={prefix} value={values} definitions={[field]} labelledBy={headingId} onChange={onChange} />
    </AccordionDetails>
  </Accordion>;
}
