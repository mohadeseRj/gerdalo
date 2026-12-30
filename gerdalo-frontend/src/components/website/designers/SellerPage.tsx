'use client';

import { useState, useEffect, useRef } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { ArrowDownward, ExpandMore, DrawOutlined, ShoppingBagOutlined, LocalShippingOutlined, PaymentsOutlined } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { safeLoginPath } from '@/lib/login-path';
import { sellerGuide, type Guide, type GuideText } from '@/services/sellerService';
import SellerForm from './SellerForm';
import DirectoryCard from './DirectoryCard';

const icons = [DrawOutlined, ShoppingBagOutlined, LocalShippingOutlined, PaymentsOutlined];

export default function SellerPage({ terms = false }: { terms?: boolean }) {
  const t = useTranslations('common.seller');
  const locale = useLocale();
  const params = useSearchParams();
  const { user, loading } = useAuth();
  const requested = params.get('next');
  const origin = requested && safeLoginPath(requested) ? requested : '';
  const [guide, setGuide] = useState<Guide>();
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [floating, setFloating] = useState(true);
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let active = true;
    setError(false);
    sellerGuide(locale).then(data => { if (active) setGuide(data); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, [locale, retry]);
  useEffect(() => {
    if (!guide || !form.current || loading) return;
    if (params.get('form')) {
      if (user?.can_sell) { location.replace(locale === 'en' ? '/en/studio/' : '/studio/'); return; }
      form.current.scrollIntoView();
    }
    const observer = new IntersectionObserver(([entry]) => setFloating(!entry.isIntersecting && entry.boundingClientRect.top > 0));
    observer.observe(form.current);
    return () => observer.disconnect();
  }, [guide, loading, params, user, locale]);
  if (error) return <Alert severity="error" action={<Button onClick={() => setRetry(n => n + 1)}>{t('retry')}</Button>}>{t('error')}</Alert>;
  if (!guide) return <Skeleton height={540} />;
  if (terms) return <Stack gap={2} sx={{ maxWidth: 850, mx: 'auto', p: 3 }}>
    <Typography variant="h4">{t('terms_version')} {guide.version}</Typography>
    {!guide.translated && <Alert severity="info">{t('untranslated')}</Alert>}
    <Typography sx={{ whiteSpace: 'pre-wrap' }}>{guide.terms ?? t('terms_changed')}</Typography>
  </Stack>;
  const fallback = t.raw('defaults') as GuideText;
  const content = guide.guide ?? { ...fallback, title: t('title'), intro: t('intro') };
  const jump = () => form.current?.scrollIntoView({ behavior: 'smooth' });
  return <Stack gap={{ xs: 2, md: 5 }} sx={{ maxWidth: 1140, mx: 'auto', py: { xs: 2, md: 5 }, px: { xs: 2, md: 3 } }}>
    <Stack gap={1.5} alignItems="start" sx={{ bgcolor: 'var(--paper-100)', p: { xs: 2, md: 4 }, borderRadius: 'var(--radius-lg)' }}>
      <Typography variant="h4" component="h1" fontWeight={800}>{content.title}</Typography>
      <Typography>{content.intro}</Typography>
      <Button variant="contained" onClick={jump}>{content.cta || t('cta')}</Button>
    </Stack>
    <Typography variant="h5" component="h2">{content.how || t('how')}</Typography>
    <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr 1fr', md: 'repeat(4,1fr)' }, gap: 1.5 }}>
      {content.steps.map((item, index) => {
        const Icon = icons[index];
        return <Stack key={index} gap={1} alignItems="start" sx={{ p: 1.5, border: '1px solid var(--line)', borderRadius: 'var(--radius-md)' }}>
          <Icon /><Typography variant="body2">{item}</Typography>
        </Stack>;
      })}
    </Box>
    <Typography variant="h5" component="h2">{content.why || t('why')}</Typography>
    <Stack gap={1} sx={{ flexDirection: { xs: 'column', md: 'row' } }}>
      {content.benefits.map((item, index) => <Typography key={index} sx={{ flex: 1, p: 1.5, bgcolor: 'var(--paper-100)', borderRadius: 'var(--radius-sm)' }}>{item}</Typography>)}
    </Stack>
    {!!guide.cards.length && <>
      <Stack direction="row" justifyContent="space-between"><Typography variant="h5">{content.designers || t('designers')}</Typography>
        <Button component={Link} href="/designers/">{content.seeAll || t('seeAll')}</Button></Stack>
      <Box component="ul" sx={{ display: 'grid', gridAutoFlow: 'column', gridAutoColumns: { xs: '78%', md: '25%' },
        gap: 2, listStyle: 'none', p: 0, m: 0, overflowX: 'auto' }}>
        {guide.cards.map(card => <DirectoryCard key={card.slug} card={card} />)}
      </Box>
    </>}
    <Box>
      <Typography variant="h5" component="h2" sx={{ mb: 1 }}>{content.faq || t('faq')}</Typography>
      {content.questions.map((question, index) => <Accordion key={index} disableGutters>
        <AccordionSummary expandIcon={<ExpandMore />}>{question}</AccordionSummary>
        <AccordionDetails>{content.answers[index]}</AccordionDetails>
      </Accordion>)}
    </Box>
    <Box ref={form} id="form" sx={{ scrollMarginTop: 100, pb: 5 }}>
      <Stack direction="row" justifyContent="space-between" alignItems="center" mb={2}>
        <Typography variant="h5" component="h2">{t('form')}</Typography>
        <Button onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t('guide')}</Button>
      </Stack>
      <SellerForm guide={guide} origin={origin} />
    </Box>
    {floating && <Button variant="dark" onClick={jump} sx={{ position: 'fixed', bottom: { xs: 88, md: 24 }, right: 20,
      zIndex: 5, gap: 1, boxShadow: 'var(--shadow-card)' }}><ArrowDownward />{t('jump')}</Button>}
  </Stack>;
}
