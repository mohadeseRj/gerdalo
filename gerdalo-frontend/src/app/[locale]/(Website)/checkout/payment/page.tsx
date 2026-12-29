import { getTranslations } from 'next-intl/server';
import PaymentReview from '@/components/website/checkout/PaymentReview';

export async function generateMetadata() {
  const t = await getTranslations('common.checkoutPayment');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default function Page() {
  return <PaymentReview />;
}
