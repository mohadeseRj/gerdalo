'use client';

import { Stack, ToggleButton, ToggleButtonGroup } from '@mui/material';
import { NextIntlClientProvider, useLocale, useTranslations } from 'next-intl';
import { useState, type ReactNode } from 'react';
import english from '@/dictionaries/en/common.json';
import persian from '@/dictionaries/fa/common.json';

const messages = {
  fa: { common: { catalogAttributes: persian.catalogAttributes } },
  en: { common: { catalogAttributes: english.catalogAttributes } },
};

export default function CatalogAttributeLanguage({ children }: { children: ReactNode }) {
  const siteLocale = useLocale();
  const labels = useTranslations("common.interfaceLabels");
  const [selected, setSelected] = useState<'fa' | 'en'>();
  const locale = selected ?? (siteLocale === 'en' ? 'en' : 'fa');

  return <NextIntlClientProvider locale={locale} messages={messages[locale]}>
    <Stack spacing={1.5} lang={locale} dir={locale === 'fa' ? 'rtl' : 'ltr'}>
      <ToggleButtonGroup exclusive size="small" value={locale} aria-label={labels("attributeLanguage")}
        onChange={(_, value: 'fa' | 'en' | null) => { if (value) setSelected(value); }} sx={{ alignSelf: 'start' }}>
        <ToggleButton value="fa" lang="fa">{labels("persian")}</ToggleButton>
        <ToggleButton value="en" lang="en">{labels("english")}</ToggleButton>
      </ToggleButtonGroup>
      {children}
    </Stack>
  </NextIntlClientProvider>;
}
