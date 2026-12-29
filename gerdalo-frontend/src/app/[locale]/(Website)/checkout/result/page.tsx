import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import PaymentResult from '@/components/website/checkout/PaymentResult';

export async function generateMetadata() {
  const t = await getTranslations('common.checkoutResult');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default function Page() {
  return <Suspense><PaymentResult /></Suspense>;
}
