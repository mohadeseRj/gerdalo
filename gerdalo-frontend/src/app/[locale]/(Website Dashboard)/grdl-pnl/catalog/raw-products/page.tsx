import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import RawCatalogList from '@/components/website-dashboard/catalog/raw/RawCatalogList';

export const metadata = { title: 'کالاهای خام' };

export default function Page() {
  return <><PanelBreadcrumb title="کالاهای خام" /><RawCatalogList /></>;
}
