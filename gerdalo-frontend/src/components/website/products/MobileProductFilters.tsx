"use client";

import { useEffect, useState } from 'react';
import { Button } from '@mui/material';
import { FilterDrawer } from './FilterPanel';
import { useLocale, useTranslations } from 'next-intl';
import { productService, type ListingPage } from '@/services/productService';
import StorefrontFilters, { clearFilters, type FilterProps } from './StorefrontFilters';

export default function MobileProductFilters({ query, change, data, count }: FilterProps & { count: number }) {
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
  return <FilterDrawer count={count} open={!!draft} onClose={close}
    onOpen={() => {
      window.history.pushState({ filterDialog: true }, '');
      setPending(false);
      setPreview(data);
      setDraft(query);
    }}
    onClear={() => { setPending(true); setDraft(clearFilters(query)); }}
    action={<Button fullWidth variant="contained" data-testid="apply-mobile-filters" onClick={() => {
      if (!draft) return;
      window.history.replaceState(null, '');
      setDraft(undefined);
      change(draft);
    }}>{!pending && preview ? t('showProducts', { count: preview.total }) : t('showResults')}</Button>}>
    {draft && <StorefrontFilters mobile query={draft} data={preview ?? data}
      change={next => { setPending(true); setDraft(next); }} />}
  </FilterDrawer>;
}
