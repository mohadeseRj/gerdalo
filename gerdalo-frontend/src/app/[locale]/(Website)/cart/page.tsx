import { getTranslations } from 'next-intl/server';
import CartView from '@/components/website/cart/CartView';

export async function generateMetadata() {
  const t = await getTranslations('common.shoppingCart');
  return { title: t('title'), robots: { index: false, follow: false } };
}

export default function Page() {
  return <CartView />;
}
