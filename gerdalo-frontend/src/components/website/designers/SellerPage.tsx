'use client';

import { useState, useEffect, useRef } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Skeleton, Stack, Typography } from '@mui/material';
import { ArrowDownward, Add, OpenInNew } from '@mui/icons-material';
import { useLocale, useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Link } from '@/i18n/routing';
import { useAuth } from '@/contexts/AuthContext';
import { safeLoginPath } from '@/lib/login-path';
import { sellerGuide, type Guide, type GuideText } from '@/services/sellerService';
import SellerForm from './SellerForm';
import DirectoryCard from './DirectoryCard';
import styles from './SellerPage.module.css';

const parcel = 'Minimalist Parcel Box Icon';
const steps = [
  'Minimalist pencil icon isolated on transparent background',
  'Minimalist transparent shopping bag icon',
  parcel,
  'Minimalist payment card icon',
];
const benefits = [
  parcel,
  'Transparent delivery truck icon with yellow accents',
  'Minimalist golden C circle icon',
  'Minimalist yellow profile browser icon',
  'Minimalist rising analytics bars',
];

function GuideItems({ items, images, flow = false }: { items: string[]; images: string[]; flow?: boolean }) {
  const locale = useLocale();
  const List = flow ? 'ol' : 'ul';
  return <List className={flow ? styles.steps : styles.benefits}>
    {items.map((item, index) => <li key={index}>
      {flow && <span className={styles.number}>{(index + 1).toLocaleString(locale)}</span>}
      <Box component="img" src={'/images/designer/' + images[index] + '.webp'} alt="" />
      <span>{item}</span>
    </li>)}
  </List>;
}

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
  return <div className={styles.page}>
    <div className={styles.content}>
      <section className={styles.hero}>
        <div>
          <Typography component="h1">{content.title}</Typography>
          <Typography>{content.intro}</Typography>
          <Button variant="contained" className={styles.primary} onClick={jump}>{content.cta || t('cta')}</Button>
        </div>
        <Box component="img" src="/images/designer/Frosted glass tablet with yellow accents.webp"
          width={1554} height={792} alt="" />
      </section>
      <section>
        <Typography component="h2">{content.how || t('how')}</Typography>
        <GuideItems items={content.steps} images={steps} flow />
      </section>
      <section className={styles.why}>
        <Typography component="h2">{content.why || t('why')}</Typography>
        <GuideItems items={content.benefits} images={benefits} />
      </section>
      {!!guide.cards.length && <section>
        <Stack direction="row" justifyContent="space-between"><Typography component="h2">{content.designers || t('designers')}</Typography>
          <Button component={Link} href="/designers/">{content.seeAll || t('seeAll')}</Button></Stack>
        <Box component="ul" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2,minmax(0,1fr))', md: 'repeat(4,minmax(0,1fr))' },
          gap: 2, listStyle: 'none', p: 0, m: 0 }}>
          {guide.cards.map(card => <DirectoryCard key={card.slug} card={card} />)}
        </Box>
      </section>}
      <section className={styles.faq}>
        <Typography component="h2">{content.faq || t('faq')}</Typography>
        <div>
          {content.questions.map((question, index) => <Accordion key={index} disableGutters>
            <AccordionSummary expandIcon={<Add />}>
              <Typography fontSize="inherit" fontWeight="inherit">{question}</Typography>
            </AccordionSummary>
            <AccordionDetails>{content.answers[index]}</AccordionDetails>
          </Accordion>)}
        </div>
      </section>
      <Box ref={form} id="form" sx={{ scrollMarginTop: 100 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="center" gap={1} mb={1.5}>
          <Typography component="h2" className={styles.formTitle}>{t('form')}</Typography>
          <Button className={styles.guide} startIcon={<OpenInNew />} onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}>{t('guide')}</Button>
        </Stack>
        <SellerForm guide={guide} origin={origin} />
      </Box>
    </div>
    {floating && <Button variant="dark" onClick={jump} sx={{ position: 'fixed', bottom: { xs: 88, md: 24 }, insetInlineStart: 20,
      zIndex: 5, gap: 1, boxShadow: 'var(--shadow-card)' }}><ArrowDownward />{t('jump')}</Button>}
  </div>;
}
