"use client";

import { Alert, Box, Button, Chip, Paper, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';
import PrivateImage from '@/components/website/reviews/PrivateImage';
import ReviewForm from '@/components/website/reviews/ReviewForm';
import { useFeedbackDate } from '@/components/website/reviews/ProductFeedback';
import { useAuth } from '@/contexts/AuthContext';
import { Link } from '@/i18n/routing';
import { productImageUrl } from '@/lib/product-format';
import { reviewService, type MyFeedback, type MyReview, type ReviewItem } from '@/services/reviewService';
import AccountComments from './AccountComments';
import ReviewStars from '@/components/website/reviews/ReviewStars';

const tabs = ['waiting', 'mine', 'questions', 'blog'] as const;
type TabName = (typeof tabs)[number];
const page = (item: ReviewItem, anchor: string, query = '') => item.slug
  ? `/products/${encodeURIComponent(item.slug)}${query}${anchor}` : null;

/** "My reviews and questions" (F-321 to F-323); blog comments keep their own tab (D-20). */
export default function AccountReviews() {
  const t = useTranslations('common.reviews');
  const title = useTranslations('common.accountComments');
  const locale = useLocale();
  const date = useFeedbackDate();
  const { user, loading } = useAuth();
  const userId = user?.id;
  const [tab, setTab] = useState<TabName>('waiting');
  const [data, setData] = useState<MyFeedback>();
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [writing, setWriting] = useState<{ item: ReviewItem; review?: MyReview }>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ severity: 'success' | 'warning' | 'error'; text: string }>();

  useEffect(() => {
    const wanted = new URLSearchParams(window.location.search).get('tab') as TabName | null;
    if (wanted && tabs.includes(wanted)) setTab(wanted);
  }, []);

  useEffect(() => { setData(undefined); }, [userId, locale]);
  useEffect(() => {
    setFailed(false);
    if (loading || !userId) return;
    const abort = new AbortController();
    reviewService.mine(locale, abort.signal).then(setData).catch(() => { if (!abort.signal.aborted) setFailed(true); });
    return () => abort.abort();
  }, [loading, userId, locale, retry]);

  function choose(next: TabName) {
    setTab(next);
    setMessage(undefined);
    const url = new URL(window.location.href);
    url.searchParams.set('tab', next);
    window.history.replaceState(window.history.state, '', url);
  }

  async function remove(action: () => Promise<unknown>) {
    setBusy(true);
    setMessage(undefined);
    try {
      await action();
      setMessage({ severity: 'success', text: t('deleted') });
    } catch {
      setMessage({ severity: 'error', text: t('deleteFailed') });
    } finally {
      setBusy(false);
      setRetry(value => value + 1);
    }
  }

  const api = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api';
  const name = (item: ReviewItem, href: string | null) => <Typography component="h2" fontWeight={700} sx={{ overflowWrap: 'anywhere' }}>
    {href ? <Link href={href} prefetch={false} style={{ color: 'inherit' }}>{item.name}</Link> : item.name}
  </Typography>;
  const row = (key: string, item: ReviewItem, children: ReactNode) => <Paper component="li" key={key} variant="outlined" sx={{ p: 2 }}>
    <Stack direction="row" gap={2} alignItems="flex-start">
      <Box sx={{ width: 64, height: 64, flexShrink: 0, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
        {productImageUrl(item.image, api) && <Box component="img" src={productImageUrl(item.image, api)!} alt="" sx={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
      </Box>
      <Stack spacing={1} sx={{ minWidth: 0, flex: 1 }}>{children}</Stack>
    </Stack>
  </Paper>;
  const details = (item: ReviewItem) => (item.color || item.size) && <Typography variant="body2" color="text.secondary">
    {[item.color, item.size].filter(Boolean).join(locale === 'fa' ? '، ' : ', ')}
  </Typography>;
  const list = (children: ReactNode[], empty: string) => children.length
    ? <Stack component="ul" spacing={1.5} sx={{ m: 0, p: 0, listStyle: 'none' }}>{children}</Stack>
    : <Typography color="text.secondary">{empty}</Typography>;

  function content() {
    if (tab === 'blog') return <AccountComments />;
    if (failed || (!loading && !userId)) return <Alert severity="error"
      action={userId && <Button onClick={() => setRetry(value => value + 1)}>{t('retry')}</Button>}>{t('loadError')}</Alert>;
    if (!data) return <Typography role="status">{t('loading')}</Typography>;
    if (tab === 'waiting') return list(data.waiting.map(item => row(`${item.type}-${item.item}`, item, <>
      {name(item, page(item, '#reviews'))}
      {details(item)}
      <Button variant="contained" size="small" sx={{ alignSelf: 'flex-start' }} onClick={() => setWriting({ item })}>{t('write')}</Button>
    </>)), t('account.emptyWaiting'));
    if (tab === 'mine') return list(data.reviews.map(review => row(String(review.id), review, <>
      {name(review, page(review, '#reviews'))}
      {details(review)}
      <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
        <ReviewStars readOnly size="small" value={review.rating} getLabelText={value => t('stars', { count: value })} />
        <Chip size="small" variant="outlined" label={t(`status.${review.status}`)} />
        <Typography variant="body2" color="text.secondary">{date(review.date)}</Typography>
      </Stack>
      {review.body && <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{review.body}</Typography>}
      {review.images.length > 0 && <Stack direction="row" gap={1} flexWrap="wrap">
        {review.images.map((image, index) => <PrivateImage key={image} path={reviewService.imagePath(locale, review.id, image)} alt={t('imageNumber', { number: index + 1 })} />)}
      </Stack>}
      {review.status === 'rejected' && review.reason && <Alert severity="warning">{t('reason', { reason: review.reason })}</Alert>}
      {review.status !== 'published' && review.published && <Typography variant="body2" color="text.secondary">{t('account.previousStays')}</Typography>}
      <Stack direction="row" gap={1} flexWrap="wrap">
        <Button size="small" variant="outlined" onClick={() => setWriting({ item: review, review })}>{t(review.status === 'rejected' ? 'resend' : 'edit')}</Button>
        {review.can_delete && <Button size="small" variant="text" color="error" disabled={busy}
          onClick={() => void remove(() => reviewService.remove(locale, review.id))}>{t('delete')}</Button>}
      </Stack>
    </>)), t('account.emptyMine'));
    return list(data.questions.map(question => {
      const href = question.status === 'published' ? page(question, '#questions', `?question=${question.id}`) : page(question, '#questions');
      return row(String(question.id), question, <>
        {name(question, href)}
        <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {question.status === 'published' && href ? <Link href={href} prefetch={false} style={{ color: 'inherit' }}>{question.body}</Link> : question.body}
        </Typography>
        <Stack direction="row" gap={1.5} flexWrap="wrap" alignItems="center">
          <Chip size="small" variant="outlined" label={t(`questionStatus.${question.status}`)} />
          <Typography variant="body2" color="text.secondary">{date(question.date)}</Typography>
        </Stack>
        {question.answer && <Box sx={{ borderInlineStart: '3px solid var(--line)', paddingInlineStart: 1.5 }}>
          <Typography variant="body2" fontWeight={700}>{t('questions.shop')}</Typography>
          <Typography sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{question.answer}</Typography>
        </Box>}
        {question.status === 'pending' && <Button size="small" variant="text" color="error" disabled={busy} sx={{ alignSelf: 'flex-start' }}
          onClick={() => void remove(() => reviewService.removeQuestion(locale, question.id))}>{t('delete')}</Button>}
      </>);
    }), t('account.emptyQuestions'));
  }

  return <Paper variant="outlined" sx={{ p: { xs: 2, md: 3 } }}>
    <Stack spacing={2.5} sx={{ minWidth: 0 }}>
      <Typography component="h1" variant="h5" fontWeight={800}>{title('title')}</Typography>
      <Tabs value={tab} onChange={(_, value: TabName) => choose(value)} variant="scrollable" allowScrollButtonsMobile aria-label={title('title')}>
        {tabs.map(value => <Tab key={value} value={value} label={t(`account.tabs.${value}`)} id={`reviews-tab-${value}`} aria-controls="reviews-panel" />)}
      </Tabs>
      {message && <Alert severity={message.severity}>{message.text}</Alert>}
      <Box role="tabpanel" id="reviews-panel" aria-labelledby={`reviews-tab-${tab}`}>{content()}</Box>
    </Stack>
    {writing && <ReviewForm type={writing.item.type} id={writing.item.item} name={writing.item.name} review={writing.review}
      onClose={() => setWriting(undefined)} onSent={success => {
        setWriting(undefined);
        setMessage({ severity: success ? 'success' : 'warning', text: t(success ? 'sent' : 'conflict') });
        setRetry(value => value + 1);
        if (success) choose('mine');
      }} />}
  </Paper>;
}
