import { getTranslations } from 'next-intl/server';
import TaxonomyManager from '@/components/catalog/TaxonomyManager';
import { requireDesigner } from '@/lib/studio-session';

export async function generateMetadata() {
  const t = await getTranslations('taxonomyPanel');
  return { title: t('collections') };
}

export default async function Page() {
  await requireDesigner();
  return <TaxonomyManager types={['collections']} />;
}
