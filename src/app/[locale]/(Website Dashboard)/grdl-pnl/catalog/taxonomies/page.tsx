import { getTranslations } from 'next-intl/server';
import TaxonomyManager from '@/components/catalog/TaxonomyManager';

export async function generateMetadata() {
  const t = await getTranslations('taxonomyPanel');
  return { title: t('heading') };
}

export default function Page() {
  return <TaxonomyManager admin />;
}
