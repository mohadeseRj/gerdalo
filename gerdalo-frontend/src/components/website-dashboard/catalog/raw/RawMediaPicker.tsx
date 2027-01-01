'use client';

import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, LinearProgress,
  Pagination, Paper, Stack, TextField, Typography,
} from '@mui/material';
import FileUploadOutlined from '@mui/icons-material/FileUploadOutlined';
import InsertDriveFileOutlined from '@mui/icons-material/InsertDriveFileOutlined';
import { ApiError } from '@/lib/api-client';
import { productImageUrl } from '@/lib/product-format';
import { rawCatalogService, type RawFile, type RawMedia } from '@/services/rawCatalogService';
import { useTranslations } from "next-intl";

export default function RawMediaPicker({ kind, title, onPick, onClose, printLimit }: {
  kind: RawMedia['kind'];
  title: string;
  onPick: (file: RawFile) => void;
  onClose: () => void;
  printLimit: number;
}) {
  const panelText = useTranslations("panel.rawMediaPicker");
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ items: RawFile[]; total: number }>();
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const photo = kind === 'photo';
  const kb = photo ? 5120 : printLimit;
  const limit = new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 2 }).format(kb / 1024);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');
      rawCatalogService.library(kind, query.trim(), page, controller.signal).then(data => {
        if (!controller.signal.aborted) setResult(data);
      }).catch(() => {
        if (!controller.signal.aborted) setError(panelText("timer"));
      }).finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    }, query ? 250 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [kind, page, query]);

  async function upload(file?: File) {
    if (!file) return;
    if (file.size > kb * 1024) {
      setError(panelText("rawMediaPicker") + limit + panelText("rawMediaPicker2"));
      return;
    }
    setUploading(true);
    setError('');
    try {
      onPick(await rawCatalogService.upload(kind, file));
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.errors?.file?.[0] ?? panelText("rawMediaPicker3") : panelText("rawMediaPicker3"));
    } finally {
      setUploading(false);
    }
  }

  return <Dialog open onClose={uploading ? undefined : onClose} fullWidth maxWidth="sm">
    <DialogTitle>{title}</DialogTitle>
    <DialogContent>
      <Stack gap={2} sx={{ pt: 1 }}>
        <Stack direction={{ xs: 'column', sm: 'row' }} gap={1.5}>
          <TextField size="small" fullWidth label={panelText("label")} value={query} onChange={event => { setQuery(event.target.value); setPage(1); }} />
          <Button component="label" variant="contained" startIcon={<FileUploadOutlined />} disabled={uploading} sx={{ flexShrink: 0 }}>

           {panelText("button")}
            <input hidden type="file" aria-label={panelText("button")} accept={photo ? '.png,.jpg,.jpeg,.webp' : kind === 'model3d' ? '.glb' : '.zip,.psd,.ai,.pdf'}
              onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void upload(file); }} />
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">
          {photo ? panelText("typography") : kind === 'model3d' ? 'GLB' : panelText("typography2")}{panelText("typography3")} {limit} {panelText("typography4")}
        </Typography>
        {(loading || uploading) && <LinearProgress aria-label={panelText("arialabel")} />}
        {error && <Alert severity="error">{error}</Alert>}
        {!loading && !result?.items.length && <Typography color="text.secondary">{panelText("typography5")}</Typography>}
        <Box sx={{ display: 'grid', gridTemplateColumns: photo ? 'repeat(auto-fill, minmax(110px, 1fr))' : '1fr', gap: 1 }}>
          {result?.items.map(file => <Paper key={file.id} variant="outlined" sx={{ overflow: 'hidden' }}>
            <Button fullWidth onClick={() => onPick(file)} disabled={uploading} aria-label={panelText("arialabel2") + file.name}
              sx={{ p: 1, display: 'flex', justifyContent: photo ? 'center' : 'flex-start', gap: 1, flexDirection: photo ? 'column' : 'row', textTransform: 'none' }}>
              {file.url
                ? <Box component="img" src={productImageUrl(file.url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api')} alt="" sx={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 1 }} />
                : <InsertDriveFileOutlined aria-hidden="true" />}
              <Typography variant="caption" noWrap sx={{ maxWidth: '100%' }} dir="auto">{file.name}</Typography>
            </Button>
          </Paper>)}
        </Box>
        {(result?.total ?? 0) > 18 && <Pagination count={Math.ceil(result!.total / 18)} page={page} onChange={(_, value) => setPage(value)} />}
      </Stack>
    </DialogContent>
    <DialogActions><Button onClick={onClose} disabled={uploading}>{panelText("close")}</Button></DialogActions>
  </Dialog>;
}
