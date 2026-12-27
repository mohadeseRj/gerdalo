'use client';

import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, LinearProgress, MenuItem, Paper, Stack, Tab, Tabs, Table,
  TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { hasPermission } from '@/lib/permissions';
import { PageUrls } from '@/lib/pages';
import { productImageUrl } from '@/lib/product-format';
import { rawCatalogService, type RawList, type RawStatus } from '@/services/rawCatalogService';

export const rawStatusLabels = { draft: 'پیش‌نویس', published: 'منتشرشده', inactive: 'غیرفعال' };
const labels = { all: 'همه', ...rawStatusLabels };
const base = PageUrls.WebsiteDashboard.CatalogRawProducts;
const number = new Intl.NumberFormat('fa-IR');

export default function RawCatalogList() {
  const { user } = useAuth();
  const canCreate = hasPermission(user?.permissions, 'catalog.products.create');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const [status, setStatus] = useState<RawStatus | 'all'>('all');
  const [page, setPage] = useState(0);
  const [data, setData] = useState<RawList>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError(false);
      const params = new URLSearchParams({ page: String(page + 1) });
      if (query.trim()) params.set('q', query.trim());
      if (category) params.set('category_id', category);
      if (status !== 'all') params.set('status', status);
      rawCatalogService.list(params, controller.signal).then(result => {
        if (!controller.signal.aborted) setData(result);
      }).catch(() => {
        if (!controller.signal.aborted) setError(true);
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, category, status, page, retry]);

  const total = Object.values(data?.counts ?? {}).reduce((sum, count) => sum + Number(count), 0);
  const firstItem = !query && !category && status === 'all';
  return <Stack gap={2.5}>
    <Stack direction={{ xs: 'column', sm: 'row' }} gap={2} justifyContent="space-between" alignItems={{ sm: 'center' }}>
      <Typography variant="h4" component="h1">کالاهای خام</Typography>
      {hasPermission(user?.permissions, 'catalog.variants.view') && <Button component={Link} href={PageUrls.WebsiteDashboard.CatalogBulk}>قیمت و موجودی گروهی</Button>}
      {canCreate && (total > 0 || !firstItem) && <Button component={Link} href={base + 'new/'} variant="contained" startIcon={<AddIcon />}>کالای خام جدید</Button>}
    </Stack>
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ p: 2 }}>
        <TextField size="small" label="جست‌وجوی نام کالا" value={query} onChange={event => { setQuery(event.target.value); setPage(0); }}
          sx={{ flex: 1 }} />
        <TextField select size="small" label="دسته" value={category} onChange={event => { setCategory(event.target.value); setPage(0); }}
          sx={{ minWidth: { sm: 220 } }}>
          <MenuItem value="">همهٔ دسته‌ها</MenuItem>
          {data?.categories.map(item => <MenuItem key={item.id} value={String(item.id)}>{item.name}</MenuItem>)}
        </TextField>
      </Stack>
      <Tabs value={status} onChange={(_, value) => { setStatus(value); setPage(0); }} variant="scrollable" scrollButtons="auto" aria-label="وضعیت کالا">
        {(Object.keys(labels) as (RawStatus | 'all')[]).map(key => (
          <Tab key={key} value={key} label={labels[key] + ' (' + number.format(key === 'all' ? total : data?.counts[key] ?? 0) + ')'} />
        ))}
      </Tabs>
      {loading && <LinearProgress aria-label="در حال بارگذاری کالاها" />}
      {error && <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>تلاش دوباره</Button>}>فهرست کالاها دریافت نشد.</Alert>}
      {!loading && !error && !data?.items.length && <Stack alignItems="center" gap={2} sx={{ p: { xs: 3, sm: 6 } }}>
        <Typography color="text.secondary">{firstItem ? 'هنوز کالای خامی ثبت نشده است.' : 'کالایی با این شرایط پیدا نشد.'}</Typography>
        {canCreate && firstItem && <Button component={Link} href={base + 'new/'} variant="contained">اولین مورد را بساز</Button>}
      </Stack>}
      {!!data?.items.length && <TableContainer>
        <Table size="small" aria-label="کالاهای خام" sx={{ minWidth: 660 }}>
          <TableHead><TableRow>{['نام کالا', 'دسته', 'قیمت پایه (تومان)', 'موجودی', 'وضعیت', ''].map(label => <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{data.items.map(item => <TableRow key={item.id} hover>
            <TableCell component="th" scope="row">
              <Stack direction="row" gap={1.5} alignItems="center">
                <Box sx={{ width: 48, height: 48, borderRadius: 1, overflow: 'hidden', flexShrink: 0, bgcolor: 'action.hover' }}>
                  {item.photo && <Box component="img" src={productImageUrl(item.photo, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api')} alt="" sx={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </Box>
                <Typography variant="body2">{item.name}</Typography>
              </Stack>
            </TableCell>
            <TableCell>{data.categories.find(value => value.id === item.category_id)?.name ?? '—'}</TableCell>
            <TableCell>{item.price_toman === null ? '—' : number.format(item.price_toman)}
              {!item.price_ready && <Chip size="small" color="warning" label="قیمت ناقص" />}
            </TableCell>
            <TableCell>{number.format(item.stock)}</TableCell>
            <TableCell><Chip size="small" label={rawStatusLabels[item.status]} color={item.status === 'published' ? 'success' : item.status === 'draft' ? 'warning' : 'default'} /></TableCell>
            <TableCell><Button component={Link} href={base + item.id + '/'} aria-label={'باز کردن ' + item.name}>باز کردن</Button></TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>}
      {!!data?.total && <TablePagination component="div" count={data.total} page={page} rowsPerPage={20}
        rowsPerPageOptions={[20]} onPageChange={(_, value) => setPage(value)}
        labelDisplayedRows={({ from, to, count }) => number.format(from) + ' تا ' + number.format(to) + ' از ' + number.format(count)}
        getItemAriaLabel={type => type === 'next' ? 'صفحهٔ بعد' : 'صفحهٔ قبل'} />}
    </Paper>
  </Stack>;
}
