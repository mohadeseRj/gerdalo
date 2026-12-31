"use client";

import { useEffect, useState } from 'react';
import { Button, Drawer, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack } from '@mui/material';
import styles from './ProductsListing.module.css';
import CloseIcon from '@mui/icons-material/Close';
import TuneIcon from '@mui/icons-material/Tune';
import { useLocale, useTranslations } from 'next-intl';
import { productService, type ListingPage } from '@/services/productService';
import StorefrontFilters, { clearFilters, type FilterProps } from './StorefrontFilters';

export default function MobileProductFilters({ query, change, data, count, catalog }: FilterProps & { count: number }) {
  const t = useTranslations('common.products');
  const locale = useLocale();
  const [draft, setDraft] = useState<URLSearchParams>();
  const [preview, setPreview] = useState<ListingPage>();
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!draft) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      productService.listing(draft, controller.signal, locale)
        .then(result => { if (!controller.signal.aborted) setPreview(result); })
        .catch(() => { if (!controller.signal.aborted) setPreview(undefined); })
        .finally(() => { if (!controller.signal.aborted) setPending(false); });
    }, 150);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [draft, locale]);

  useEffect(() => {
    if (!draft) return;
    const close = () => setDraft(undefined);
    window.addEventListener('popstate', close);
    return () => window.removeEventListener('popstate', close);
  }, [Boolean(draft)]);

  function close() {
    if (window.history.state?.filterDialog) window.history.back();
    else setDraft(undefined);
  }
  const trigger = <Button variant="outlined" startIcon={<TuneIcon />} onClick={() => {
      window.history.pushState({ filterDialog: true }, '');
      setPending(false);
      setPreview(data);
      setDraft(query);
    }}>{t('filters')}{count > 0 || !catalog ? ' (' + count + ')' : ''}</Button>;
  const content = <>
      <DialogTitle component="div">
        <Stack direction="row" alignItems="center" justifyContent="space-between">
          {t('filters')}
          <Button onClick={() => { setPending(true); setDraft(clearFilters(query)); }}>{t('removeAll')}</Button>
          <IconButton aria-label={t('close')} onClick={close}><CloseIcon /></IconButton>
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        {draft && <StorefrontFilters mobile catalog={catalog} query={draft} data={preview ?? data}
          change={next => { setPending(true); setDraft(next); }} />}
      </DialogContent>
      <DialogActions sx={{ p: 2 }}>
        <Button fullWidth variant="contained" data-testid="apply-mobile-filters" onClick={() => {
          if (!draft) return;
          window.history.replaceState(null, '');
          setDraft(undefined);
          change(draft);
        }}>{!pending && preview ? t('showProducts', { count: preview.total }) : t('showResults')}</Button>
      </DialogActions>
  </>;
  return <>
    {trigger}
    {catalog ? <Drawer anchor="left" open={!!draft} onClose={close}
      slotProps={{ paper: { className: styles.page + " " + styles.drawer, role: "dialog", "aria-label": t("filters") } }}>
      {content}
    </Drawer> : <Dialog fullScreen open={!!draft} onClose={close}>{content}</Dialog>}
  </>;
}
