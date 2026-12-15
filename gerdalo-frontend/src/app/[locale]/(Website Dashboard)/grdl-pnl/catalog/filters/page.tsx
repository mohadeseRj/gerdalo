import { getTranslations } from 'next-intl/server';
import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import CatalogFiltersAdmin from '@/components/website-dashboard/catalog/CatalogFiltersAdmin';

export async function generateMetadata() {
  const t = await getTranslations('common.filterConfiguration');
  return { title: t('title') };
}

export default async function Page() {
  const t = await getTranslations('common.filterConfiguration');
  return <><PanelBreadcrumb title={t('title')} /><CatalogFiltersAdmin /></>;
}
