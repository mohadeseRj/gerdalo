"use client";

import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { PaginationItem, Alert, Skeleton, Box, Breadcrumbs, Button, Chip, MenuItem, Pagination, Paper, Stack, TextField, Typography } from '@mui/material';
import { SectionError, SectionLoading } from '@/components/common/SectionFeedback';
import Section from '@/components/website/ds/Section';
import { Link } from '@/i18n/routing';
import { listingPath, filters, indexable, latestListing, listingQuery, sorts } from '@/lib/storefront';
import { productService, type ListingPage } from '@/services/productService';
import { productsWidth } from './productsLayout';
import hub from './ProductsHub.module.css';
import styles from './ProductsListing.module.css';
import ProductCard from './ProductCard';
import MobileProductFilters from './MobileProductFilters';
import StorefrontFilters, { clearFilters, updateFilter } from './StorefrontFilters';

const grid = {
  display: 'grid', gap: { xs: 1.5, md: 2.5 },
  gridTemplateColumns: { xs: 'repeat(2,minmax(0,1fr))', sm: 'repeat(3,minmax(0,1fr))', xl: 'repeat(4,minmax(0,1fr))' },
};

const catalogGrid = {
  display: 'grid', gridAutoRows: '1fr', gap: { xs: 1.5, md: 2 },
  gridTemplateColumns: {
    xs: 'repeat(2,minmax(0,1fr))',
    sm: 'repeat(2,minmax(0,1fr))',
    md: 'repeat(3,minmax(0,1fr))',
  },
  '@media (max-width: 359px)': { gridTemplateColumns: 'minmax(0,1fr)' },
};

function CatalogLoading({ label }: { label: string }) {
  return <Box role="status" aria-label={label} aria-busy sx={catalogGrid}>
    {Array.from({ length: 8 }, (_, index) => <Box key={index} className={styles.skeleton}>
      <Skeleton variant="rectangular" sx={{ aspectRatio: '1.42', height: 'auto' }} />
      <Stack sx={{ p: 1.5 }}>
        <Skeleton width="80%" />
        <Skeleton width="45%" />
        <Skeleton width="30%" />
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Skeleton width="55%" />
          <Skeleton variant="circular" width={36} height={36} />
        </Stack>
      </Stack>
    </Box>)}
  </Box>;
}

// A list filtered by raw product or category carries that choice to the design page.
function designQuery(query: URLSearchParams) {
  const model = query.get('model');
  if (model) {
    const variant = query.get('variant');
    return '?' + new URLSearchParams({ products: variant ? `${model}:${variant}` : model, from: model });
  }
  const category = query.get('printable_on')?.split(',')[0];
  return category ? '?' + new URLSearchParams({ category }) : '';
}

function savePosition() {
  window.history.replaceState({ ...history.state, listingScroll: window.scrollY }, '');
}

export default function ProductsListing({ initial }: { initial: ListingPage | null }) {
  const locale = useLocale();
  const t = useTranslations('common.products');
  const search = useSearchParams();
  const query = listingQuery(new URLSearchParams(search.toString()));
  const key = query.toString();
  const type = query.get('type') ?? 'ready';
  const term = query.get('q');
  const order = query.get('sort') ?? (term ? 'relevance' : 'newest');
  const [data, setData] = useState<ListingPage | undefined>(initial ?? undefined);
  const [loadedType, setLoadedType] = useState(type);
  const [error, setError] = useState(!initial);
  const [loading, setLoading] = useState(false);
  const [retry, setRetry] = useState(0);
  const top = useRef<HTMLDivElement>(null);
  const restore = useRef<number | null>(null);
  const request = useRef<AbortController | null>(null);
  const requestKey = useRef(key);
  const active = filters.flatMap(field => (query.get(field)?.split(',') ?? []).map(value => ({ field, value })));
  const category = query.get('category');
  const name = data?.options.category?.find(item => item.value === category)?.label;

  useEffect(() => {
    const save = () => savePosition();
    const onBack = () => {
      if (listingQuery(new URLSearchParams(location.search)).toString() === requestKey.current) return;
      request.current?.abort();
      restore.current = Number(history.state?.listingScroll);
    };
    restore.current = Number(history.state?.listingScroll);
    const saveOnLink = (event: MouseEvent) => {
      if (event.target instanceof Element && event.target.closest('article a')) save();
    };
    document.addEventListener('click', saveOnLink, true);
    window.addEventListener('pagehide', save);
    window.addEventListener('popstate', onBack);
    return () => {
      document.removeEventListener('click', saveOnLink, true);
      window.removeEventListener('pagehide', save);
      window.removeEventListener('popstate', onBack);
    };
  }, []);

  useEffect(() => {
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (robots) robots.content = indexable(new URLSearchParams(key)) ? 'index, follow' : 'noindex, follow';
    const controller = new AbortController();
    request.current = controller;
    requestKey.current = key;
    setLoading(true);
    setError(false);
    const load = () => productService.listing(new URLSearchParams(key), controller.signal, locale);
    latestListing(controller.signal, load, result => {
        setData(result);
        setLoadedType(new URLSearchParams(key).get('type') ?? 'ready');
        const corrected = new URLSearchParams(key);

        for (const [field, values] of Object.entries(result.selected)) {
          if (values.length) corrected.set(field, values.join(','));
          else corrected.delete(field);
        }
        if (Number(corrected.get('page')) > result.last_page) corrected.set('page', String(result.last_page));
        if (!corrected.size) corrected.set('type', 'ready');
        if (corrected.toString() !== key) {
          window.history.replaceState(null, '', '?' + corrected.toString().replaceAll('%2C', ','));
        }
      })
      .catch(() => { if (!controller.signal.aborted) setError(true); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [key, retry, locale]);

  useEffect(() => {
    if (!loading && restore.current !== null) {
      const position = restore.current;
      restore.current = null;
      requestAnimationFrame(() => window.scrollTo(0, position));
    }
  }, [loading]);

  function change(next: URLSearchParams, page?: number) {
    if (page) next.set('page', String(page));
    else next.delete('page');
    if (!next.size) next.set('type', 'ready');
    if (next.toString() === key) return;
    request.current?.abort();
    savePosition();
    window.history.pushState(null, '', '?' + next.toString().replaceAll('%2C', ','));
    if (page) top.current?.scrollIntoView();
  }

  const props = { query, change, data: loadedType === type ? data : undefined };
  const pageHref = (page: number) => {
    const next = new URLSearchParams(query);
    next.set("page", String(page));
    return "/products?" + next.toString();
  };
  const clear = () => change(clearFilters(query));
  const availableSorts = sorts.filter(value => (value !== "relevance" || term) && (type === "ready" || !["rating", "discount"].includes(value)));
  const title = term ? t('results', { term }) : t(type);
  const offline = error && typeof navigator !== "undefined" && !navigator.onLine;
  const emptyCategory = name && active.length === 1;
  const catalog = type === 'ready' && !term;
  const loadingCards = catalog
    ? <CatalogLoading label={t('loading')} />
    : <SectionLoading layout={grid} count={8} item={{ height: 245 }} />;
  const controls = (
    <Stack direction="row" gap={1} className={catalog ? styles.controls : undefined}
      sx={{ alignItems: 'center', justifyContent: 'space-between', '@media (scripting: none)': { display: 'none' },
        ...(!catalog && { bgcolor: 'var(--paper-0)', position: { xs: 'sticky', lg: 'static' }, top: 72, zIndex: 2, py: 1 }) }}>
      <Box sx={{ display: { lg: 'none' } }}>
        <MobileProductFilters {...props} catalog={catalog} count={active.length} />
      </Box>
      <TextField id="listing-sort" select size="small" label={t('sort')} value={order}
        variant={catalog ? 'standard' : 'outlined'}
        slotProps={catalog ? { input: { disableUnderline: true }, inputLabel: { shrink: true } } : undefined}
        sx={{ minWidth: catalog ? 0 : 160 }}
        onChange={event => {
          const next = new URLSearchParams(query);
          next.set('sort', event.target.value);
          change(next);
        }}>
        {availableSorts.map(value => <MenuItem key={value} value={value}>{t(value)}</MenuItem>)}
      </TextField>
    </Stack>
  );
  return <Box className={catalog ? hub.page + " " + styles.page : undefined} sx={catalog ? undefined : { bgcolor: 'var(--paper-0)', pb: 6 }}>
    <Section sx={catalog ? { ...productsWidth, px: { xs: 1.5, sm: 2, md: 0 } } : undefined}>
      <Box ref={top} className={catalog ? styles.header : undefined} sx={{ pt: catalog ? 2 : 3, scrollMarginTop: 100 }}>
        <Breadcrumbs aria-label={t('breadcrumb')}>
          <Link href="/">{t('home')}</Link>
          <Link href="/products">{t('breadcrumbProducts')}</Link>
          <Typography>{t(type)}</Typography>
          {name && <Typography>{name}</Typography>}
        </Breadcrumbs>
        <Stack direction="row" flexWrap="wrap" alignItems="center" gap={1} sx={{ my: 2 }} className={catalog ? styles.heading : undefined}>
          <Typography component="h1" variant="h5" fontWeight={800}>{title}</Typography>
          <Typography role="status">{data && (!error || offline) ? t('count', { count: data.total }) : t('loading')}</Typography>
          {term && <Button component={Link} href="/products?type=ready">{t('clearSearch')}</Button>}
          {catalog && controls}
        </Stack>
      </Box>
      <Box sx={{
        display: 'grid',
        '& > noscript': { display: catalog ? 'none' : 'contents', '@media (scripting: none)': { display: 'contents' } },
        gridTemplateColumns: {
          xs: 'minmax(0,1fr)',
          lg: catalog ? '24% minmax(0,1fr)' : 'clamp(240px,24vw,320px) minmax(0,1fr)',
        },
        gap: catalog ? 2.5 : 3,
      }}>
        <noscript>
          <Paper component="details" variant="outlined" sx={{ p: 2, alignSelf: "start", "& summary": { cursor: "pointer" } }}>
            <summary>{t("filters")} ? {t("sort")}</summary>
            <Stack component="form" method="get" spacing={2} sx={{ mt: 2 }}>
              <input type="hidden" name="type" value={type} />
              {["q", "model", "variant"].map(field => query.has(field) &&
                <input key={field} type="hidden" name={field} value={query.get(field) ?? ""} />)}
              <TextField select label={t("sort")} name="sort" defaultValue={order} slotProps={{ select: { native: true } }}>
                {availableSorts.map(value => <option key={value} value={value}>{t(value)}</option>)}
              </TextField>
              {Object.entries(data?.options ?? {}).map(([field, options]) => options.length > 0 &&
                <TextField key={field} select label={t(field)} name={field} defaultValue={query.get(field) ?? ""}
                  slotProps={{ select: { native: true } }}>
                  <option value="">{t("removeAll")}</option>
                  {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
                </TextField>)}
              <TextField name="min_price" label={t("from")} defaultValue={query.get("min_price")} />
              <TextField name="max_price" label={t("to")} defaultValue={query.get("max_price")} />
              {type !== "design" && <label><input type="checkbox" name="in_stock" value="1" defaultChecked={query.has("in_stock")} />{t("in_stock")}</label>}
              {type === "ready" && <label><input type="checkbox" name="discount" value="1" defaultChecked={query.has("discount")} />{t("onlyDiscount")}</label>}
              <Button type="submit" variant="contained">{t("apply")}</Button>
              <Button component={Link} href={listingPath(clearFilters(query))}>{t("removeAll")}</Button>
            </Stack>
          </Paper>
        </noscript>
        <Paper component="aside" variant="outlined" className={catalog ? styles.panel : undefined} sx={{ display: { xs: 'none', lg: 'block' }, '@media (scripting: none)': { display: 'none' }, p: 2, alignSelf: 'start',
          position: 'sticky', top: 100, maxHeight: 'calc(100dvh - 110px)', overflowY: 'auto', borderRadius: 'var(--radius-sm)' }}>
          <Stack direction="row" alignItems="center" justifyContent="space-between">
            <Typography fontWeight={800}>{t('filters')}</Typography>
            <Button disabled={!active.length} onClick={clear}>{t('removeAll')}</Button>
          </Stack>
          <StorefrontFilters key={type} catalog={catalog} {...props} />
        </Paper>
        <Box sx={{ minWidth: 0 }}>
          {!catalog && controls}
          {!catalog && active.length > 0 && <Stack direction="row" gap={1} sx={{ overflowX: 'auto', flexWrap: { lg: 'wrap' }, my: 1, '& > *': { flexShrink: 0 } }}>
            {active.map(({ field, value }) => <Chip key={field + value}
              label={data?.options[field]?.find(option => option.value === value)?.label ??
                (field === 'discount' ? t('onlyDiscount') : field === 'in_stock' ? t(field) : t(field) + ' ' + value)}
              onDelete={() => change(updateFilter(query, field, value))} />)}
            <Button component={Link} href={listingPath(clearFilters(query))} onClick={clear}>{t('removeAll')}</Button>
          </Stack>}
          {offline && <Alert severity="warning" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('offline')}</Alert>}
          {error && !offline ? <SectionError message={t('error')} retryLabel={t('retry')} retry={() => setRetry(n => n + 1)} />
            : !data && loading ? loadingCards
            : !data?.data.length ? <Paper variant="outlined" className={catalog ? styles.empty : undefined} sx={{ p: 4, textAlign: 'center' }}>
              <Typography>{term ? t('searchEmpty', { term }) : emptyCategory ? t('categoryEmpty') : active.length ? t('filterEmpty') : t('empty')}</Typography>
              {term || emptyCategory ? <Button component={Link} href="/products">{t(term ? 'viewProducts' : 'backProducts')}</Button>
                : active.length > 0 && <Button component={Link} href={listingPath(clearFilters(query))} onClick={clear}>{t('clearFilters')}</Button>}
              {catalog && emptyCategory && <Button onClick={clear}>{t("clearFilters")}</Button>}
            </Paper> : <>
              <Box sx={{ ...(catalog ? catalogGrid : grid), opacity: loading ? 0.5 : 1 }} data-testid="product-grid">
                {data.data.map(product => <ProductCard key={product.id}
                  catalog={catalog && loadedType === 'ready'}
                  product={{ ...product, kind: loadedType }} designQuery={designQuery(query)} />)}
              </Box>
              {data.last_page > 1 && <Stack alignItems="center" sx={{ mt: 3 }}>
                <Box sx={{ display: { xs: 'none', sm: 'block' } }}>
                  <Pagination count={data.last_page} page={data.current_page} onChange={(_, value) => change(new URLSearchParams(query), value)}
                    renderItem={item => item.page && !item.disabled ? <PaginationItem {...item} component={Link} href={pageHref(item.page)} /> : <PaginationItem {...item} />}
                    aria-label={t('pagination')} getItemAriaLabel={(kind, number) => kind === 'page' ? t('page', { page: number ?? 1 }) : t(kind === 'previous' ? 'previous' : 'next')} />
                </Box>
                <Stack direction="row" alignItems="center" sx={{ display: { sm: 'none' } }}>
                  <Button component={Link} href={pageHref(data.current_page - 1)} disabled={data.current_page === 1}>{t('previous')}</Button>
                  {data.current_page}
                  <Button component={Link} href={pageHref(data.current_page + 1)} disabled={data.current_page === data.last_page}>{t('next')}</Button>
                </Stack>
              </Stack>}
            </>}
        </Box>
      </Box>
    </Section>
  </Box>;
}
