import StudioDenied from "@/components/designer/StudioDenied";
import { getTranslations } from 'next-intl/server';
import TaxonomyManager from '@/components/catalog/TaxonomyManager';
import { studioAccess } from '@/lib/studio-session';

export async function generateMetadata() {
  const t = await getTranslations('taxonomyPanel');
  return { title: t('collections') };
}

export default async function Page() {
  if (await studioAccess() !== "full") return <StudioDenied />;
  return <TaxonomyManager types={['collections']} />;
}
