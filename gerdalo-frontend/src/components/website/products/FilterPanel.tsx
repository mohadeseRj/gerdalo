"use client";

import type { ReactNode } from 'react';
import { Accordion, AccordionSummary, AccordionDetails, Box, Button, Drawer, DialogActions, DialogContent, DialogTitle, IconButton, Paper, Stack, Typography } from '@mui/material';
import ExpandMore from '@mui/icons-material/ExpandMore';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import { useTranslations } from 'next-intl';
import styles from './ProductsListing.module.css';

export function FilterGroup({ title, active, expanded, children, headingId }: {
  title: string;
  active: boolean;
  expanded?: boolean;
  headingId?: string;
  children: ReactNode;
}) {
  return <Accordion disableGutters elevation={0} defaultExpanded={expanded ?? active}>
    <AccordionSummary id={headingId} expandIcon={<ExpandMore />}>
      <Typography fontWeight={700} className={active ? styles.activeFilter : undefined}>{title}</Typography>
    </AccordionSummary>
    <AccordionDetails>{children}</AccordionDetails>
  </Accordion>;
}

type PanelProps = {
  children: ReactNode;
  onClear: () => void;
  active: boolean;
  inline?: boolean;
};

export function FilterPanel({ children, onClear, active, inline }: PanelProps) {
  const t = useTranslations('common.products');
  return <Paper component="aside" variant="outlined" className={styles.page + ' ' + styles.panel}
    sx={inline ? undefined : { display: { xs: 'none', lg: 'block' }, '@media (scripting: none)': { display: 'none' },
      alignSelf: 'start', position: 'sticky', top: 100, maxHeight: 'calc(100dvh - 110px)', overflowY: 'auto' }}>
    <Stack direction="row" alignItems="center" justifyContent="space-between">
      <Typography fontWeight={800}>{t('filters')}</Typography>
      <Button disabled={!active} onClick={onClear}>{t('removeAll')}</Button>
    </Stack>
    {children}
  </Paper>;
}

export function FilterDrawer({ children, onClear, count, open, onOpen, onClose, action }: Omit<PanelProps, 'active'> & {
  count: number;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  action: ReactNode;
}) {
  const t = useTranslations('common.products');
  return <>
    <Box className={styles.page + ' ' + styles.controls}>
      <Button variant="outlined" startIcon={<TuneIcon />} onClick={onOpen}>
        {t('filters')}{count > 0 ? ' (' + count + ')' : ''}
      </Button>
    </Box>
    <Drawer anchor="left" open={open} onClose={onClose}
      slotProps={{ paper: { className: styles.page + ' ' + styles.drawer, role: 'dialog', 'aria-label': t('filters') } }}>
      <DialogTitle component="div">
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          {t('filters')}
          <Button onClick={onClear}>{t('removeAll')}</Button>
          <IconButton aria-label={t('close')} onClick={onClose}><CloseIcon /></IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>{children}</DialogContent>
      <DialogActions sx={{ p: 2 }}>{action}</DialogActions>
    </Drawer>
  </>;
}
