import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { layer, type Catalog, type Layer } from '@/lib/editor';
import type { Workspace } from './useDesign';
import { decode } from './decode';

export function useUploads(work: Workspace, catalog: Catalog, online: boolean, add: (items: Layer[]) => void) {
  const t = useTranslations('common.editor');
  const [images, setImages] = useState<(Layer & { aspect: number })[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ file: File; key: string }>();
  const urls = useRef<string[]>([]);
  const target = useRef({ work, add });
  target.current = { work, add };
  useEffect(() => () => { urls.current.forEach(url => URL.revokeObjectURL(url)); }, []);
  const insert = (item: Layer & { aspect: number }) => target.current.add([{ ...layer('image', item.name, target.current.work.area, item.aspect),
    src: item.src, pixelWidth: item.pixelWidth, pixelHeight: item.pixelHeight }]);
  async function upload(file?: File) {
    if (!file || busy || !online) return;
    setFailure(undefined);
    if (file.size > catalog.maxKb * 1024) return setFailure({ file, key: 'large' });
    setBusy(true);
    try {
      const { blob, width, height, vector } = await decode(file, catalog.formats, work.area);
      const src = URL.createObjectURL(blob);
      urls.current.push(src);
      const item = { ...layer('image', file.name, work.area, width / height), aspect: width / height, pixelWidth: vector ? undefined : width,
        pixelHeight: vector ? undefined : height, src };
      setImages(old => [...old, item]);
      if (target.current.work.area === work.area) target.current.add([item]);
    } catch (reason) { setFailure({ file, key: reason instanceof Error && reason.message === 'singlePage' ? 'singlePage' : 'invalid' }); }
    finally { setBusy(false); }
  }
  const input = (camera: boolean) => <Button variant="outlined" component="label" disabled={!online || busy}>
    {t(camera ? 'camera' : 'upload')}
    <input hidden type="file" capture={camera ? 'environment' : undefined} accept={camera ? 'image/*' :
      catalog.formats.flatMap(f => f === 'jpeg' ? ['.jpg', '.jpeg'] : f === 'heic' ? ['.heic', '.heif'] : ['.' + f]).join(',')}
      onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
  </Button>;
  const panel = <Stack gap={2}>
    {input(false)}
    <Box sx={{ display: { xs: 'block', md: 'none' } }}>{input(true)}</Box>
    <Typography variant="caption">{catalog.formats.join(' / ').toUpperCase()} · {catalog.maxKb / 1024} MB · 300 PPI
      {!!work.area.pixel_width && ' · ' + work.area.pixel_width + ' × ' + work.area.pixel_height + ' px'}</Typography>
    {busy && <Typography>{t('busy')}</Typography>}
    {failure && <Alert severity="error">{failure.file.name} · {t(failure.key)}
      {failure.key === 'invalid' && <Button onClick={() => upload(failure.file)}>{t('retry')}</Button>}
    </Alert>}
    {!!images.length && <Typography>{t('files')}</Typography>}
    {images.map(item => <Stack key={item.id} direction="row" gap={1}>
      <Button onClick={() => insert(item)} sx={{ gap: 1, overflowWrap: 'anywhere' }}>
        <Box component="img" src={item.src} alt="" sx={{ width: 54, height: 54, objectFit: 'contain' }} />{item.name}
      </Button>
      <Button onClick={() => setImages(old => old.filter(im => im.id !== item.id))}>{t('remove')}</Button>
    </Stack>)}
  </Stack>;
  return { upload, panel, busy };
}
