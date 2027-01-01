'use client';
import { useSearchParams } from "next/navigation";

import { useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Button, LinearProgress, Paper, Stack, Tab, Tabs, Table,
  TableBody, TableCell, TableContainer, TableHead, TablePagination, TableRow, TextField, Typography,
} from '@mui/material';
import { Link } from '@/i18n/routing';
import { catalogDesignPage, catalogDesignService, designStatuses, type CatalogDesignList as DesignList, type DesignStatus } from '@/services/catalogDesignService';
import WorkList from '@/components/designer/works/WorkList';
import CatalogDesignImage from './CatalogDesignImage';
import { CatalogDesignStatus, designStatusLabels } from './CatalogDesignStatus';
import { useTranslations } from "next-intl";

const number = new Intl.NumberFormat('fa-IR');
const date = new Intl.DateTimeFormat('fa-IR', { dateStyle: 'medium', timeZone: 'Asia/Tehran' });
const tabs = ['all', 'pending_review', ...designStatuses.filter(status => status !== 'pending_review')] as const;

export default function CatalogDesignList() {
  const panelText = useTranslations("panel.catalogDesignList");
  const initialQuery = useSearchParams().get("q") ?? "";
  const [status, setStatus] = useState<DesignStatus | 'all'>('all');
  const [search, setSearch] = useState(initialQuery);
  const [designer, setDesigner] = useState<number>();
  const [page, setPage] = useState(0);
  const [data, setData] = useState<DesignList>();
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    const timer = setTimeout(() => {
      setBusy(true);
      setError(false);
      const filters = new URLSearchParams({ page: String(page + 1) });
      if (search.trim()) filters.set('q', search.trim());
      if (designer) filters.set('designer_id', String(designer));
      if (status !== 'all') filters.set('status', status);
      catalogDesignService.list(filters, request.signal).then(result => {
        if (!request.signal.aborted) setData(result);
      }).catch(() => {
        if (!request.signal.aborted) setError(true);
      }).finally(() => {
        if (!request.signal.aborted) setBusy(false);
      });
    }, search ? 220 : 0);
    return () => { clearTimeout(timer); request.abort(); };
  }, [search, designer, status, page, retry]);

  const total = Object.values(data?.counts ?? {}).reduce((sum, count) => sum + count, 0);
  return <Stack gap={2.5}>
    <Typography variant="h4" component="h1">{panelText("typography")}</Typography>
    <Button component={Link} href="/grdl-pnl/catalog/designs/queue/" variant="contained">{panelText("reviewQueue")}</Button>
    <WorkList admin pendingOnly />
    <Paper variant="outlined" sx={{ overflow: 'hidden' }}>
      <Typography variant="h6" component="h2" sx={{ px: 2, pt: 2 }}>{panelText("typography2")}</Typography>
      <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5} sx={{ p: 2 }}>
        <TextField size="small" label={panelText("label")} value={search} onChange={event => {
          setSearch(event.target.value); setPage(0);
        }} sx={{ flex: 1 }} />
        <Autocomplete size="small" options={data?.designers ?? []} getOptionLabel={item => item.name || panelText("getOptionLabel", { id: number.format(item.id) })}
          isOptionEqualToValue={(option, value) => option.id === value.id} getOptionKey={option => option.id}
          value={data?.designers.find(item => item.id === designer) ?? null}
          onChange={(_, item) => { setDesigner(item?.id); setPage(0); }}
          clearText={panelText("clearText")} openText={panelText("openText")} closeText={panelText("closeText")} noOptionsText={panelText("noOptionsText")}
          renderInput={params => <TextField {...params} label={panelText("label2")} placeholder={panelText("placeholder")} />}
          sx={{ width: { sm: 225 } }} />
      </Stack>
      <Tabs value={status} onChange={(_, value) => { setStatus(value); setPage(0); }} aria-label={panelText("arialabel")}
        variant="scrollable" scrollButtons="auto" allowScrollButtonsMobile>
        {tabs.map(key => <Tab key={key} value={key}
          label={(key === 'all' ? panelText("all") : designStatusLabels[key]) + ' ' + number.format(key === 'all' ? total : data?.counts[key] ?? 0)} />)}
      </Tabs>
      {busy && <LinearProgress aria-label={panelText("arialabel2")} />}
      {error && <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{panelText("retry")}</Button>}>{panelText("alert")}</Alert>}
      {!busy && !error && !data?.items.length && <Typography sx={{ p: { xs: 3, sm: 5 } }} align="center" color="text.secondary">
        {status === 'all' && !designer && !search.trim() ? panelText("typography3") : panelText("typography4")}
      </Typography>}
      {!error && !!data?.items.length && <TableContainer>
        <Table size="small" aria-label={panelText("typography")} sx={{ minWidth: 570 }}>
          <TableHead><TableRow>{[panelText("tableRow"), panelText("label2"), panelText("status"), panelText("tableRow2")].map(label =>
            <TableCell key={label}>{label}</TableCell>)}</TableRow></TableHead>
          <TableBody>{data.items.map(item => <TableRow key={item.id} hover>
            <TableCell component="th" scope="row">
              <Stack direction="row" gap={1.25} alignItems="center">
                <CatalogDesignImage item={item} thumbnail />
                <Button component={Link} href={catalogDesignPage(item.id, item.version_id)} sx={{ textAlign: 'start', overflowWrap: 'anywhere' }}>
                  <bdi>{item.title}</bdi>
                </Button>
              </Stack>
            </TableCell>
            <TableCell>{item.designer.name || '—'}</TableCell>
            <TableCell><CatalogDesignStatus status={item.status} /></TableCell>
            <TableCell sx={{ whiteSpace: 'nowrap' }}>{date.format(new Date(item.created_at))}</TableCell>
          </TableRow>)}</TableBody>
        </Table>
      </TableContainer>}
      {!error && !!data?.total && <TablePagination component="div" count={data.total} page={page} rowsPerPage={20}
        rowsPerPageOptions={[20]} onPageChange={(_, value) => setPage(value)}
        labelDisplayedRows={({ from, to, count }) => number.format(from) + panelText("labelDisplayedRows") + number.format(to) + panelText("labelDisplayedRows2") + number.format(count)}
        getItemAriaLabel={type => type === 'next' ? panelText("getItemAriaLabel") : panelText("getItemAriaLabel2")} />}
    </Paper>
  </Stack>;
}
