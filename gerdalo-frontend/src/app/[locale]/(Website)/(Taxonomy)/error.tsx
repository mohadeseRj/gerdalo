'use client';

import { Alert, Button } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import Section from '@/components/website/ds/Section';

export default function ErrorPage({ reset }: { reset: () => void }) {
  const t = useTranslations('taxonomy');
  const router = useRouter();
  return <Section>
    <Alert severity="error" sx={{ my: 4 }} action={<Button onClick={() => { router.refresh(); reset(); }}>{t('retry')}</Button>}>
      {t('error')}
    </Alert>
  </Section>;
}
