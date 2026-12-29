import { getTranslations } from 'next-intl/server';
import PaymentLink from '@/components/website/checkout/PaymentLink';

export async function generateMetadata() {
  const t = await getTranslations('common.paymentLink');
  // The address is the key to paying, so it is never indexed or sent on as a referrer.
  return { title: t('title'), robots: { index: false, follow: false }, referrer: 'no-referrer' as const };
}

export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  return <PaymentLink token={(await params).token} />;
}
