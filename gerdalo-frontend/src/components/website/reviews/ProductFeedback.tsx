"use client";

import { Alert, Box, Button, Chip, Dialog, DialogContent, DialogTitle, FormControlLabel, LinearProgress, MenuItem, Paper, Stack,
  Switch, TextField, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { ApiError } from '@/lib/api-client';
import { productImageUrl } from '@/lib/product-format';
import { buildSignInUrl, withLocalePrefix } from '@/lib/redirects';
import { reviewService, type MyReview, type PublicReview, type Question, type ReviewPage, type ReviewSort, type SubjectType } from '@/services/reviewService';
import styles from '../products/ProductDetail.module.css';
import PrivateImage from './PrivateImage';
import ReviewForm from './ReviewForm';
import ReviewStars from './ReviewStars';

const REVIEWS = 5;
const QUESTIONS = 3;
const picture = (url: string) => productImageUrl(url, process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api') ?? url;

const card = { p: 2, borderRadius: 'var(--radius-md)', minWidth: 0, overflowWrap: 'anywhere' } as const;

export const useFeedbackDate = () => {
  const locale = useLocale();
  return (value: string) => new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : 'en-GB', { dateStyle: 'medium' }).format(new Date(value));
};

/** Reviews and questions of one ready product or raw model (F-145 to F-147). */
export default function ProductFeedback({ type, id, name }: { type: SubjectType; id: number; name: string }) {
  const t = useTranslations('common.reviews');
  const labels = useTranslations('common.interfaceLabels');
  const locale = useLocale();
  const date = useFeedbackDate();
  const { user } = useAuth();
  const buyer = user && user.type !== 'admin' ? user.id : undefined;
  const number = (value: number) => value.toLocaleString(locale === 'fa' ? 'fa-IR' : 'en-US');

  const [reviews, setReviews] = useState<ReviewPage>();
  const [sort, setSort] = useState<ReviewSort>('newest');
  const [photos, setPhotos] = useState(false);
  const [limit, setLimit] = useState(REVIEWS);
  const [questions, setQuestions] = useState<{ total: number; data: Question[] }>();
  const [asked, setAsked] = useState(QUESTIONS);
  const [mine, setMine] = useState<{ can_review: boolean; review: MyReview | null }>();
  const [failed, setFailed] = useState<{ reviews?: boolean; questions?: boolean }>({});
  const [retry, setRetry] = useState(0);
  const [zoomed, setZoomed] = useState<{ url: string; review: PublicReview }>();
  const [writing, setWriting] = useState(false);
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const [request, setRequest] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ place: 'reviews' | 'questions'; severity: 'success' | 'error' | 'warning'; text: string }>();
  const [focus, setFocus] = useState<string | null>(null);

  // A question opened from the account is shown with its answer (F-323).
  useEffect(() => {
    const found = new URLSearchParams(window.location.search).get('question');
    if (found && /^\d+$/.test(found)) setFocus(found);
  }, []);

  useEffect(() => {
    const abort = new AbortController();
    setFailed(current => ({ ...current, reviews: false }));
    const params = new URLSearchParams({ sort, photos: photos ? '1' : '0', limit: String(limit) });
    reviewService.published(locale, type, id, params, abort.signal).then(setReviews)
      .catch(() => { if (!abort.signal.aborted) setFailed(current => ({ ...current, reviews: true })); });
    return () => abort.abort();
  }, [locale, type, id, sort, photos, limit, retry]);

  useEffect(() => {
    const abort = new AbortController();
    setFailed(current => ({ ...current, questions: false }));
    const params = new URLSearchParams({ limit: String(asked), ...(focus ? { focus } : {}) });
    reviewService.questions(locale, type, id, params, abort.signal).then(setQuestions)
      .catch(() => { if (!abort.signal.aborted) setFailed(current => ({ ...current, questions: true })); });
    return () => abort.abort();
  }, [locale, type, id, asked, focus, retry]);

  const loaded = !!questions;
  useEffect(() => {
    if (focus && loaded) document.getElementById(`question-${focus}`)?.scrollIntoView({ block: 'center' });
  }, [focus, loaded]);

  useEffect(() => {
    setMine(undefined);
    if (!buyer) return;
    const abort = new AbortController();
    reviewService.state(locale, type, id, abort.signal).then(setMine).catch(() => {});
    return () => abort.abort();
  }, [buyer, locale, type, id, retry]);

  /** A guest signs in first and comes back to this place. */
  function signIn(anchor: string) {
    const path = window.location.pathname.replace(/^\/en(?=\/)/, '') + window.location.search + anchor;
    window.location.href = withLocalePrefix(buildSignInUrl(path), locale);
  }

  function ask() {
    setMessage(undefined);
    if (!user) return signIn('#questions');
    setRequest(crypto.randomUUID());
    setAsking(true);
  }

  async function sendQuestion() {
    setBusy(true);
    setMessage(undefined);
    try {
      await reviewService.ask(locale, type, id, text.trim(), request);
      setText('');
      setAsking(false);
      setMessage({ place: 'questions', severity: 'success', text: t('questions.sent') });
    } catch (error) {
      setMessage({ place: 'questions', severity: 'error', text: t(error instanceof ApiError && error.status === 0 ? 'offline' : 'questions.failed') });
    } finally {
      setBusy(false);
    }
  }

  function sent(success: boolean) {
    setWriting(false);
    setMessage({ place: 'reviews', severity: success ? 'success' : 'warning', text: t(success ? 'sent' : 'conflict') });
    setRetry(value => value + 1);
  }

  const note = (place: 'reviews' | 'questions') => message?.place === place &&
    <Alert severity={message.severity} onClose={() => setMessage(undefined)}>{message.text}</Alert>;
  const detail = type === 'ready' || type === 'raw';
  const problem = <Alert severity="error" action={<Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
  const summary = reviews?.summary;
  const own = mine?.review;
  const waiting = own && own.status !== 'published';
  const write = (label: string) => <Button variant="outlined" className={detail ? styles.outline : undefined} onClick={() => { setMessage(undefined); setWriting(true); }}
    sx={{ alignSelf: 'flex-start' }}>{label}</Button>;

  return <>
    <Box component="section" id="reviews" className={detail ? styles.section : undefined} aria-labelledby="reviews-title" sx={{ scrollMarginTop: 140 }}>
      <Stack spacing={detail ? 0.5 : 2}>
        <Typography component="h2" variant="h5" id="reviews-title">{t('title')}</Typography>
        {note('reviews')}
        {failed.reviews ? problem : !reviews ? <Typography role="status">{t('loading')}</Typography> : <>
          {summary!.count > 0 ? <Stack direction={{ xs: 'column', sm: 'row' }} gap={3} alignItems={{ sm: 'center' }}>
            <Stack alignItems="center" sx={{ minWidth: 140 }}>
              <Typography variant="h3" component="p" fontWeight={800}>{number(summary!.average!)}</Typography>
              <ReviewStars readOnly precision={0.1} value={summary!.average} getLabelText={value => t('stars', { count: value })} />
              <Typography variant="body2" color="text.secondary">{t('count', { count: summary!.count })}</Typography>
            </Stack>
            <Stack component="ul" spacing={0.5} sx={{ m: 0, p: 0, listStyle: 'none', flex: 1, maxWidth: 360 }}>
              {summary!.stars.map(row => <Stack component="li" key={row.stars} direction="row" gap={1} alignItems="center">
                <Typography variant="body2" sx={{ width: 56 }}>{t('stars', { count: row.stars })}</Typography>
                <LinearProgress variant="determinate" value={row.percent} aria-hidden sx={{ flex: 1, height: 8, borderRadius: 'var(--radius-pill)' }} />
                <Typography variant="body2" color="text.secondary" sx={{ width: 40, textAlign: 'end' }}>{number(row.percent)}{labels("percent")}</Typography>
              </Stack>)}
            </Stack>
          </Stack> : <Typography variant={detail ? 'body2' : 'body1'} color="text.secondary">{t('empty')}</Typography>}

          {summary!.photos.length > 0 && <Box>
            <Typography variant="subtitle2" sx={{ mb: 1 }}>{t('photos')}</Typography>
            <Stack direction="row" gap={1} sx={{ overflowX: 'auto', pb: 0.5 }}>
              {summary!.photos.map((photo, index) => <Box key={photo.url} component="button" type="button" onClick={() => setZoomed(photo)}
                aria-label={t('openPhoto', { number: index + 1 })}
                sx={{ p: 0, border: 0, bgcolor: 'transparent', cursor: 'pointer', flexShrink: 0, borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                <Box component="img" src={picture(photo.url)} alt="" loading="lazy" sx={{ display: 'block', width: 88, height: 88, objectFit: 'cover' }} />
              </Box>)}
            </Stack>
          </Box>}

          {waiting && <Paper variant="outlined" sx={card}>
            <Stack spacing={1}>
              <Stack direction="row" gap={1} alignItems="center" flexWrap="wrap">
                <Typography fontWeight={700}>{t('yours')}</Typography>
                <Chip size="small" label={t(`status.${own.status}`)} />
              </Stack>
              <ReviewStars readOnly size="small" value={own.rating} getLabelText={value => t('stars', { count: value })} />
              {own.body && <Typography sx={{ whiteSpace: 'pre-wrap' }}>{own.body}</Typography>}
              {own.images.length > 0 && <Stack direction="row" gap={1} flexWrap="wrap">
                {own.images.map((image, index) => <PrivateImage key={image} path={reviewService.imagePath(locale, own.id, image)} alt={t('imageNumber', { number: index + 1 })} />)}
              </Stack>}
              {own.status === 'rejected' && own.reason && <Typography variant="body2" color="error.main">{t('reason', { reason: own.reason })}</Typography>}
              {write(t(own.status === 'rejected' ? 'resend' : 'edit'))}
            </Stack>
          </Paper>}
          {own && !waiting && write(t('edit'))}
          {!own && mine?.can_review && write(t('write'))}
          {!own && (!buyer || mine?.can_review === false) && <Typography variant="body2" color="text.secondary">
            {t('afterPurchase')}
            {!detail && <Button variant="text" size="small" onClick={ask}>{t('questions.ask')}</Button>}
          </Typography>}

          {summary!.count > 0 && <Stack direction="row" gap={2} flexWrap="wrap" alignItems="center">
            <TextField select size="small" label={t('sort')} value={sort} sx={{ minWidth: 160 }}
              onChange={event => { setSort(event.target.value as ReviewSort); setLimit(REVIEWS); }}>
              {(['newest', 'highest', 'lowest'] as const).map(value => <MenuItem key={value} value={value}>{t(`sorts.${value}`)}</MenuItem>)}
            </TextField>
            <FormControlLabel label={t('onlyPhotos')} control={<Switch checked={photos} onChange={event => { setPhotos(event.target.checked); setLimit(REVIEWS); }} />} />
          </Stack>}
          {summary!.count > 0 && !reviews.data.length && <Typography color="text.secondary">{t('noPhotos')}</Typography>}
          {(!detail || reviews.data.length > 0) && <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>
            {reviews.data.map(review => <Paper component="li" key={review.id} variant="outlined" sx={card}>
              <Stack spacing={1}>
                <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
                  <Typography fontWeight={700}>{review.name}</Typography>
                  <Typography variant="body2" color="text.secondary">{date(review.date)}</Typography>
                  <ReviewStars readOnly size="small" value={review.rating} getLabelText={value => t('stars', { count: value })} />
                </Stack>
                {(review.color || review.size) && <Typography variant="body2" color="text.secondary">
                  {[review.color && `${t('color')}: ${review.color}`, review.size && `${t('size')}: ${review.size}`].filter(Boolean).join(locale === 'fa' ? '، ' : ', ')}
                </Typography>}
                {review.body && <Typography sx={{ whiteSpace: 'pre-wrap' }}>{review.body}</Typography>}
                {review.images.length > 0 && <Stack direction="row" gap={1} flexWrap="wrap">
                  {review.images.map((url, index) => <Box key={url} component="button" type="button" onClick={() => setZoomed({ url, review })}
                    aria-label={t('openPhoto', { number: index + 1 })}
                    sx={{ p: 0, border: 0, bgcolor: 'transparent', cursor: 'pointer', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                    <Box component="img" src={picture(url)} alt="" loading="lazy" sx={{ display: 'block', width: 72, height: 72, objectFit: 'cover' }} />
                  </Box>)}
                </Stack>}
              </Stack>
            </Paper>)}
          </Stack>}
          {reviews.data.length < reviews.total && <Button variant="text" onClick={() => setLimit(value => value + REVIEWS)} sx={{ alignSelf: 'center' }}>{t('more')}</Button>}
        </>}
      </Stack>
    </Box>

    <Box component="section" id="questions" className={detail ? styles.section : undefined} aria-labelledby="questions-title" sx={{ scrollMarginTop: 140 }}>
      <Stack spacing={detail ? 0.5 : 2}>
        <Stack direction="row" gap={2} alignItems="center" justifyContent="space-between" flexWrap="wrap">
          <Typography component="h2" variant="h5" id="questions-title">{t('questions.title')}</Typography>
          {!asking && user?.type !== 'admin' && <Button variant="outlined" className={detail ? styles.outline : undefined} onClick={ask}>{t('questions.ask')}</Button>}
        </Stack>
        {note('questions')}
        {asking && <Paper variant="outlined" sx={card}>
          <Stack spacing={1.5}>
            <TextField autoFocus multiline minRows={3} label={t('questions.label')} value={text} onChange={event => setText(event.target.value)}
              slotProps={{ htmlInput: { maxLength: 1000 } }} />
            <Stack direction="row" gap={1} justifyContent="flex-end">
              <Button variant="text" onClick={() => setAsking(false)} disabled={busy}>{t('cancel')}</Button>
              <Button variant="contained" onClick={() => void sendQuestion()} loading={busy} disabled={!text.trim()}>{t('questions.send')}</Button>
            </Stack>
          </Stack>
        </Paper>}
        {failed.questions ? problem : !questions ? <Typography role="status">{t('loading')}</Typography>
          : !questions.data.length ? <Typography variant={detail ? 'body2' : 'body1'} color="text.secondary">{t('questions.empty')}</Typography> : <>
            <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>
              {questions.data.map(question => <Paper component="li" key={question.id} id={`question-${question.id}`} variant="outlined"
                sx={{ ...card, ...(String(question.id) === focus ? { borderColor: 'var(--yellow-500)', borderWidth: 2 } : {}) }}>
                <Stack spacing={1}>
                  <Typography fontWeight={700} sx={{ whiteSpace: 'pre-wrap' }}>{question.body}</Typography>
                  <Typography variant="caption" color="text.secondary">{date(question.date)}</Typography>
                  <Box sx={{ borderInlineStart: '3px solid var(--line)', paddingInlineStart: 1.5 }}>
                    <Typography variant="body2" fontWeight={700}>{t('questions.shop')}</Typography>
                    <Typography sx={{ whiteSpace: 'pre-wrap' }}>{question.answer}</Typography>
                  </Box>
                </Stack>
              </Paper>)}
            </Stack>
            {questions.data.length < questions.total && <Button variant="text" onClick={() => setAsked(questions.data.length + QUESTIONS)} sx={{ alignSelf: 'center' }}>{t('more')}</Button>}
          </>}
      </Stack>
    </Box>

    {writing && <ReviewForm type={type} id={id} name={name} review={own} onClose={() => setWriting(false)} onSent={sent} />}
    <Dialog open={!!zoomed} onClose={() => setZoomed(undefined)} fullScreen aria-labelledby="review-photo-title">
      {zoomed && <>
        <DialogTitle id="review-photo-title" component="div">
          <Stack direction="row" alignItems="center" justifyContent="space-between" gap={2}>
            <Typography component="h2" variant="h6">{zoomed.review.name}</Typography>
            <Button variant="text" onClick={() => setZoomed(undefined)}>{t('close')}</Button>
          </Stack>
        </DialogTitle>
        <DialogContent>
          <Stack spacing={2} alignItems="center">
            <Box component="img" src={picture(zoomed.url)} alt={t('photoOf', { name: zoomed.review.name })} sx={{ maxWidth: '100%', maxHeight: '65vh', objectFit: 'contain' }} />
            <ReviewStars readOnly value={zoomed.review.rating} getLabelText={value => t('stars', { count: value })} />
            {zoomed.review.body && <Typography sx={{ maxWidth: 640, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{zoomed.review.body}</Typography>}
          </Stack>
        </DialogContent>
      </>}
    </Dialog>
  </>;
}
