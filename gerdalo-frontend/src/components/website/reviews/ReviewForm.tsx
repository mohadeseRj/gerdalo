"use client";

import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { ApiError } from '@/lib/api-client';
import { reviewService, type MyReview, type SubjectType } from '@/services/reviewService';
import PrivateImage from './PrivateImage';
import ReviewStars from './ReviewStars';

const LIMIT = 5;
const KINDS = ['image/jpeg', 'image/png', 'image/webp'];

/** Shrinks a photo before sending it; the camera's hidden data is left behind. */
async function shrink(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('image')), 'image/jpeg', 0.85));
}

/** Writes a new review or a new version of one (F-146, F-322). */
export default function ReviewForm({ type, id, name, review, onClose, onSent }: {
  type: SubjectType; id: number; name: string; review?: MyReview | null;
  onClose: () => void;
  /** Called after the review was sent, and after it turned out to have changed elsewhere. */
  onSent: (sent: boolean) => void;
}) {
  const t = useTranslations('common.reviews');
  const locale = useLocale();
  const [rating, setRating] = useState<number | null>(review?.rating ?? null);
  const [body, setBody] = useState(review?.body ?? '');
  const [kept, setKept] = useState(review?.images ?? []);
  const [files, setFiles] = useState<{ blob: Blob; key: string }[]>([]);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  // The same press sent twice is counted once.
  const request = useMemo(() => crypto.randomUUID(), [rating, body, kept, files]); // eslint-disable-line react-hooks/exhaustive-deps
  const previews = useMemo(() => files.map(file => ({ key: file.key, url: URL.createObjectURL(file.blob) })), [files]);
  useEffect(() => () => previews.forEach(preview => URL.revokeObjectURL(preview.url)), [previews]);
  const count = kept.length + files.length;

  async function add(list: FileList | null) {
    const chosen = Array.from(list ?? []);
    setProblem(undefined);
    if (count + chosen.length > LIMIT) setProblem(t('form.tooMany'));
    try {
      const added: { blob: Blob; key: string }[] = [];
      for (const file of chosen.slice(0, LIMIT - count)) {
        if (!KINDS.includes(file.type)) throw new Error('kind');
        added.push({ blob: await shrink(file), key: crypto.randomUUID() });
      }
      setFiles(current => [...current, ...added].slice(0, LIMIT - kept.length));
    } catch {
      setProblem(t('form.badImage'));
    }
  }

  async function send() {
    if (!rating) return setProblem(t('form.ratingRequired'));
    const form = new FormData();
    form.set('rating', String(rating));
    form.set('body', body);
    form.set('version', String(review?.version ?? 0));
    form.set('request_id', request);
    kept.forEach(image => form.append('keep[]', image));
    files.forEach((file, index) => form.append('images[]', file.blob, `photo-${index + 1}.jpg`));
    setBusy(true);
    setProblem(undefined);
    try {
      await reviewService.submit(locale, type, id, form);
      onSent(true);
    } catch (error) {
      if (error instanceof ApiError && error.status === 409) return onSent(false);
      setProblem(t(error instanceof ApiError && error.status === 0 ? 'offline'
        : error instanceof ApiError && error.errors && Object.keys(error.errors).some(key => key.startsWith('images')) ? 'form.badImage' : 'form.failed'));
    } finally {
      setBusy(false);
    }
  }

  const remove = (label: string, action: () => void) => <IconButton size="small" aria-label={label} onClick={action} disabled={busy}
    sx={{ position: 'absolute', top: 2, insetInlineEnd: 2, bgcolor: 'var(--paper-0)', '&:hover': { bgcolor: 'var(--paper-100)' } }}>
    <DeleteOutlineIcon fontSize="small" />
  </IconButton>;

  return <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth="sm">
    <DialogTitle>{t(review ? 'form.editTitle' : 'form.title', { name })}</DialogTitle>
    <DialogContent>
      <Stack spacing={2}>
        <Box>
          <Typography component="p" id="review-rating">{t('form.rating')}</Typography>
          <ReviewStars size="large" value={rating} aria-labelledby="review-rating" getLabelText={value => t('stars', { count: value })}
            onChange={(_, value) => { setRating(value); setProblem(undefined); }} />
        </Box>
        <TextField label={t('form.body')} value={body} multiline minRows={3} onChange={event => setBody(event.target.value)}
          slotProps={{ htmlInput: { maxLength: 2000 } }} />
        <Stack spacing={1}>
          <Typography variant="body2">{t('form.images', { count, limit: LIMIT })}</Typography>
          <Stack direction="row" gap={1} flexWrap="wrap">
            {kept.map((image, index) => <Box key={image} sx={{ position: 'relative' }}>
              <PrivateImage path={reviewService.imagePath(locale, review!.id, image)} alt={t('imageNumber', { number: index + 1 })} size={96} />
              {remove(t('form.removeImage', { number: index + 1 }), () => setKept(current => current.filter(item => item !== image)))}
            </Box>)}
            {previews.map((preview, index) => <Box key={preview.key} sx={{ position: 'relative' }}>
              <Box component="img" src={preview.url} alt={t('imageNumber', { number: kept.length + index + 1 })}
                sx={{ display: 'block', width: 96, height: 96, objectFit: 'cover', borderRadius: 'var(--radius-sm)' }} />
              {remove(t('form.removeImage', { number: kept.length + index + 1 }), () => setFiles(current => current.filter(file => file.key !== preview.key)))}
            </Box>)}
          </Stack>
          <Button component="label" variant="outlined" disabled={busy || count >= LIMIT} sx={{ alignSelf: 'flex-start' }}>
            {t('form.addImage')}
            <input hidden type="file" multiple accept={KINDS.join(',')} onChange={event => { void add(event.target.files); event.target.value = ''; }} />
          </Button>
        </Stack>
        <Typography variant="caption" color="text.secondary">{t(review?.published ? 'form.editNote' : 'form.note')}</Typography>
        {problem && <Alert severity="error">{problem}</Alert>}
      </Stack>
    </DialogContent>
    <DialogActions>
      <Button variant="text" onClick={onClose} disabled={busy}>{t('cancel')}</Button>
      <Button variant="contained" onClick={() => void send()} loading={busy}>{t('form.send')}</Button>
    </DialogActions>
  </Dialog>;
}
