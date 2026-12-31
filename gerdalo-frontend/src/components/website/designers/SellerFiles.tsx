import { useState, useEffect } from 'react';
import { Avatar, Alert, Box, Button, LinearProgress, Stack, Typography } from '@mui/material';
import DescriptionOutlined from '@mui/icons-material/DescriptionOutlined';
import styles from './Application.module.css';
import { useLocale, useTranslations } from 'next-intl';
import { picture, uploadPicture } from '@/services/sellerService';

export function PrivatePicture({ path }: { path: string }) {
  const [src, setSrc] = useState('');
  const [broken, setBroken] = useState(false);
  const t = useTranslations('common.seller');
  useEffect(() => {
    let cancelled = false;
    let url = '';
    picture(path).then(value => {
      url = value;
      if (cancelled) URL.revokeObjectURL(url);
      else setSrc(value);
    }).catch(() => { if (!cancelled) setBroken(true); });
    return () => { cancelled = true; if (url) URL.revokeObjectURL(url); };
  }, [path]);
  if (broken) return <Typography>{t('file_invalid')}</Typography>;
  return src ? <Box component="img" src={src} alt="" sx={{ maxWidth: '100%', maxHeight: 300, objectFit: 'contain' }} /> : <LinearProgress />;
}

export default function SellerFiles({ endpoint, kind, ids, limit, change, setBusy, busy, error, field, birthDocument }: {
  endpoint: string; kind: 'identity' | 'sample' | 'avatar'; ids: string[]; limit: number;
  field: string; birthDocument: boolean;
  change: (ids: string[]) => void; setBusy: (busy: boolean) => void; busy: boolean; error?: string;
}) {
  const t = useTranslations('common.seller');
  const locale = useLocale();
  const [progress, setProgress] = useState<number>();
  const [failure, setFailure] = useState<File>();
  const label = field;
  const filled = kind === 'identity' && ids.length > 0;
  const title = label === 'identity_file' && !birthDocument ? 'identityFront' : label;
  const max = kind === 'avatar' ? 2 : 5;
  async function upload(file?: File) {
    if (!file || busy || ids.length >= limit) return;
    setFailure(undefined);
    if (file.size > max * 1024 * 1024 || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setFailure(file);
      return;
    }
    setBusy(true);
    setProgress(0);
    try {
      const id = await uploadPicture(endpoint, kind, file, setProgress);
      change([...ids, id]);
    } catch { setFailure(file); }
    finally { setBusy(false); setProgress(undefined); }
  }
  const input = (camera: boolean) => <Button variant="outlined" component="label" disabled={busy || ids.length >= limit}>
    {t(camera ? 'camera' : 'upload')}
    <input hidden disabled={busy || ids.length >= limit} type="file" accept="image/png,image/jpeg,image/webp" capture={camera ? 'environment' : undefined}
      onChange={e => { void upload(e.target.files?.[0]); e.target.value = ''; }} />
  </Button>;
  return <Stack className={styles.upload} id={label} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); void upload(e.dataTransfer.files[0]); }}>
    <Box className={styles.fileLabel}>
      <Typography fontWeight={600}>{kind === 'identity' ? <>{t(title)} <span>*</span></> : t('optionalField', { label: t(label) })}</Typography>
      <Typography variant="caption">{ids.length.toLocaleString(locale)}/{limit.toLocaleString(locale)}</Typography>
    </Box>
    {!filled && <>
      {kind === 'avatar' && !ids.length ? <Avatar sx={{ alignSelf: 'center', width: 64, height: 64 }} /> : kind !== 'avatar' && <DescriptionOutlined fontSize="large" />}
      <Typography variant="caption">{t('fileLimits', { max })}</Typography>
      <Stack direction="row" gap={1} flexWrap="wrap" justifyContent="center">{input(false)}<Box sx={{ display: { md: 'none' } }}>{input(true)}</Box></Stack>
    </>}
    {progress !== undefined && <LinearProgress variant="determinate" value={progress} />}
    {(failure || error) && <Alert severity="error">{failure ? t('file_invalid') : error}
      {failure && <Button disabled={busy} onClick={() => void upload(failure)}>{t('retry')}</Button>}</Alert>}
    {ids.length > 0 && <ul className={styles.previews}>
      {ids.map(id => <li key={id} className={kind === 'avatar' ? styles.avatar : undefined}>
        {kind === 'identity' ? <Typography>{t('identityUploaded')}</Typography> : <PrivatePicture path={endpoint + '/files/' + id} />}
        <Button size="small" disabled={busy} onClick={() => change(ids.filter(value => value !== id))}>{t('remove')}</Button>
      </li>)}
    </ul>}
  </Stack>;
}
