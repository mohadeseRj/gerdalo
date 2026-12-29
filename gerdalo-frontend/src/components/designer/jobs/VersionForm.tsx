'use client';

import { Alert, Button, Stack, TextField, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { decode } from '@/components/website/editor/decode';
import { ApiError } from '@/lib/api-client';
import type { Area } from '@/lib/editor';
import { studioJobs, type Area as PrintArea } from '@/services/designJobService';
import { useJobFormat } from './useJobFormat';

const ACCEPT = '.png,.jpg,.jpeg,.webp,.pdf,.svg';
const pixels = (mm: number) => Math.round(mm / 25.4 * 300);

/** PDF and SVG are drawn to a picture at print size before they are sent; pictures go as they are. */
async function prepare(file: File, area: PrintArea): Promise<File> {
  const target = { pixel_width: pixels(area.width_mm), pixel_height: pixels(area.height_mm) } as Area;
  const result = await decode(file, ['png', 'jpeg', 'webp', 'pdf', 'svg'], target);
  if (result.blob === file) return file;
  let blob = result.blob;
  if (blob.type === 'image/svg+xml') {
    const url = URL.createObjectURL(blob);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      const scale = Math.min(6000, Math.max(target.pixel_width, target.pixel_height)) / Math.max(image.naturalWidth, image.naturalHeight);
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
      blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(made => made ? resolve(made) : reject(new Error())));
    } finally { URL.revokeObjectURL(url); }
  }
  return new File([blob], file.name.replace(/\.\w+$/, '') + '.png', { type: 'image/png' });
}

/** One numbered version: a preview and a final file for every print place (F-356). */
export default function VersionForm({ job, places, limits, onSent, onStale }: {
  job: number; places: PrintArea[]; limits: { mb: number; minimum: number; warning: number };
  onSent: () => void; onStale: () => void;
}) {
  const t = useTranslations('studio.customJobs');
  const format = useJobFormat();
  const [preview, setPreview] = useState<File>();
  const [files, setFiles] = useState<Record<number, File>>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [low, setLow] = useState<number[]>();
  const ready = !!preview && places.every(place => files[place.index]);

  const fileError = (code: string) => t(`fileErrors.${['format', 'size', 'pixels', 'quality', 'preview', 'missing'].includes(code) ? code : 'format'}`,
    { mb: format.number(limits.mb), ppi: format.number(limits.minimum) });

  async function submit(acceptLow: boolean) {
    setBusy(true);
    setErrors({});
    setLow(undefined);
    const body = new FormData();
    try {
      body.append('preview', await prepare(preview!, places[0]));
    } catch {
      setErrors({ preview: fileError('format') });
      setBusy(false);
      return;
    }
    for (const place of places) {
      try {
        body.append(`files[${place.index}]`, await prepare(files[place.index], place));
      } catch {
        setErrors({ [`files.${place.index}`]: fileError('format') });
        setBusy(false);
        return;
      }
    }
    body.append('note', note);
    if (acceptLow) body.append('accept_low', '1');
    try {
      await studioJobs.send(format.locale, `jobs/${job}/versions`, body);
      onSent();
    } catch (error) {
      const known = error instanceof ApiError ? error : undefined;
      if (known?.status === 409) onStale();
      else if (known?.code === 'low_quality') setLow((known.data as { places?: number[] }).places ?? []);
      else if (known?.errors) setErrors(Object.fromEntries(Object.entries(known.errors).map(([key, value]) => [key, fileError(value[0])])));
      else setErrors({ form: t('sendError') });
    } finally {
      setBusy(false);
    }
  }

  const picker = (label: string, file: File | undefined, error: string | undefined, choose: (file: File) => void) => <Stack gap={0.5} alignItems="flex-start">
    <Typography variant="body2" fontWeight={700}>{label}</Typography>
    <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
      <Button component="label" variant="outlined" disabled={busy}>
        {t('chooseFile')}
        <input hidden type="file" accept={ACCEPT} onChange={event => {
          const chosen = event.target.files?.[0];
          event.target.value = '';
          if (chosen) { setLow(undefined); setErrors({}); choose(chosen); }
        }} />
      </Button>
      <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>{file?.name}</Typography>
    </Stack>
    {error && <Alert severity="error">{error}</Alert>}
  </Stack>;

  return <Stack gap={2}>
    <Typography variant="body2" color="text.secondary">{t('fileRules', { mb: format.number(limits.mb), ppi: format.number(limits.warning) })}</Typography>
    {picker(t('preview'), preview, errors.preview, setPreview)}
    {places.map(place => <div key={place.index}>
      {picker(t('finalFile', { place: place.name, width: format.number(place.width_mm / 10), height: format.number(place.height_mm / 10) }),
        files[place.index], errors[`files.${place.index}`], file => setFiles(current => ({ ...current, [place.index]: file })))}
    </div>)}
    <TextField label={t('note')} value={note} onChange={event => setNote(event.target.value)} multiline minRows={2} inputProps={{ maxLength: 1000 }} />
    {errors.form && <Alert severity="error">{errors.form}</Alert>}
    {low ? <Alert severity="warning" action={<Button disabled={busy} onClick={() => void submit(true)}>{t('sendAnyway')}</Button>}>
      {t('lowQuality', { places: places.filter(place => low.includes(place.index)).map(place => place.name).join(t('separator')), ppi: format.number(limits.warning) })}
    </Alert> : <Button variant="contained" disabled={!ready || busy} sx={{ alignSelf: 'flex-start' }} onClick={() => void submit(false)}>
      {busy ? t('sending') : t('send')}
    </Button>}
  </Stack>;
}
