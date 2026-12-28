import { getTranslations } from 'next-intl/server';
import ShippingEntry from '@/components/website/cart/ShippingEntry';

export async function generateMetadata() {
  const t = await getTranslations('common.shoppingCart');
  return { title: t('shippingTitle'), robots: { index: false, follow: false } };
}

export default function Page() {
  return <ShippingEntry />;
}
