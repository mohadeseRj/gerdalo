import { useEffect, useRef, useState } from 'react';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { layer, type Catalog, type Layer } from '@/lib/editor';
import type { Workspace } from './useDesign';
import { decode } from './decode';
import { fileUrl, type Project } from './projects';

export function useUploads(work: Workspace, catalog: Catalog, online: boolean, add: (items: Layer[]) => void, initial: Layer[] = [], projects: Project[] = []) {
  const interfaceText = useTranslations("common.interfaceLabels");
  const t = useTranslations('common.editor');
  const [images, setImages] = useState<(Layer & { aspect: number })[]>(() => initial.map(l => ({ ...l, aspect: l.pixelWidth ? l.pixelWidth / l.pixelHeight! : l.width / l.height })));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ file: File; key: string }>();
  const urls = useRef<string[]>([]);
  const target = useRef({ work, add });
  const [libraryError, setLibraryError] = useState(false);
  const previous = projects.flatMap(p => (p.snapshot?.files ?? []).map(f => ({ ...f, project: p.id })))
    .filter((f, index, list) => list.findIndex(item => item.asset === f.asset) === index && !images.some(item => item.asset === f.asset));
  async function reuse(file: typeof previous[number]) {
    try {
      const src = await fileUrl(file.project, file.asset);
      urls.current.push(src);
      const image = new Image();
      image.src = src;
      await image.decode();
      const aspect = image.naturalWidth / image.naturalHeight;
      const item = { ...layer('image', file.name, work.area, aspect), src, asset: file.asset, aspect,
        pixelWidth: image.naturalWidth, pixelHeight: image.naturalHeight };
      setImages(old => [...old, item]);
      insert(item);
    } catch { setLibraryError(true); }
  }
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
      if (target.current.work.area === work.area) insert(item);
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
    <Typography variant="caption">{catalog.formats.join(' / ').toUpperCase()} · {catalog.maxKb / 1024} {interfaceText("uploadResolution")}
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
    {!!previous.length && <Typography>{t('accountFiles')}</Typography>}
    {previous.map(file => <Button key={file.asset} disabled={!online} onClick={() => void reuse(file)}>{file.name}</Button>)}
    {libraryError && <Alert severity="error">{t('error')}</Alert>}
  </Stack>;
  return { upload, panel, busy, images };
}
