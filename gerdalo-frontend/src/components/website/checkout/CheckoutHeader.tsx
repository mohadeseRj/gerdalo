'use client';

import { SupportAgent } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import Section from '@/components/website/ds/Section';
import SiteLogo from '@/components/website/SiteLogo';
import { Link, usePathname } from '@/i18n/routing';
import { PageUrls } from '@/lib/pages';

const steps = [
  { id: 'stepCart', href: '/cart' },
  { id: 'stepShipping', href: '/checkout/shipping' },
  { id: 'stepPayment', href: '/checkout/payment' },
] as const;

/** Logo, step bar and support; nothing else from shipping on (F-230). */
export default function CheckoutHeader() {
  const t = useTranslations('common.checkoutShipping');
  const header = useTranslations('common.website.header');
  const pathname = usePathname();
  // The result page follows payment and keeps it marked.
  const current = pathname.startsWith('/checkout/result') ? 2 : Math.max(1, steps.findIndex(step => pathname.startsWith(step.href)));

  return <Box component="header" sx={{ position: 'sticky', top: 0, zIndex: 1100, bgcolor: 'var(--paper-0)', borderBottom: '1px solid var(--line)', py: 1 }}>
    <Section component="div">
      <Box sx={{ display: 'grid', alignItems: 'center', columnGap: 2, rowGap: 1,
        gridTemplateColumns: { xs: '1fr auto', md: '1fr auto 1fr' }, gridTemplateAreas: { xs: '"logo support" "steps steps"', md: '"logo steps support"' } }}>
        <Box sx={{ gridArea: 'logo', justifySelf: 'start' }}>
          <Link href={PageUrls.Website.Home} aria-label={header('homeAriaLabel')}><SiteLogo imageHeight={36} /></Link>
        </Box>
        <Box component="nav" aria-label={t('stepsLabel')} sx={{ gridArea: 'steps', justifySelf: 'center' }}>
          <Stack component="ol" direction="row" alignItems="center" gap={1} sx={{ listStyle: 'none', m: 0, p: 0 }}>
            {steps.map((step, index) => <Stack component="li" key={step.id} direction="row" alignItems="center" gap={1}>
              {index > 0 && <Box aria-hidden sx={{ width: { xs: 16, sm: 32 }, height: 2, bgcolor: index <= current ? 'var(--ink-900)' : 'var(--line)' }} />}
              {index < current
                ? <Link href={step.href} style={{ fontSize: 14, fontWeight: 700 }}>{t(step.id)}</Link>
                : <Typography aria-current={index === current ? 'step' : undefined} variant="body2"
                  color={index === current ? 'text.primary' : 'text.secondary'}
                  sx={{ fontWeight: index === current ? 800 : 500, borderBottom: index === current ? '3px solid var(--yellow-500)' : 0 }}>
                  {t(step.id)}
                </Typography>}
            </Stack>)}
          </Stack>
        </Box>
        <Button component={Link} href="/contact" variant="text" startIcon={<SupportAgent />} sx={{ gridArea: 'support', justifySelf: 'end' }}>
          {t('support')}
        </Button>
      </Box>
    </Section>
  </Box>;
}
