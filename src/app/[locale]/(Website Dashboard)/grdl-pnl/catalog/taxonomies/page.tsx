import { getTranslations } from 'next-intl/server';
import AdminTaxonomyManager from '@/components/website-dashboard/catalog/AdminTaxonomyManager';

export async function generateMetadata() {
  const t = await getTranslations('taxonomyPanel');
  return { title: t('heading') };
}

export default function Page() {
  return <AdminTaxonomyManager />;
}
