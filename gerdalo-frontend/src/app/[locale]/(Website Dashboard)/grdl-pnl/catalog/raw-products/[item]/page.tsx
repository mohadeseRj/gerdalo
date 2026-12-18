import { notFound } from 'next/navigation';
import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import RawCatalogForm from '@/components/website-dashboard/catalog/raw/RawCatalogForm';
import { PageUrls } from '@/lib/pages';

export const metadata = { title: 'کالای خام' };

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  const id = item === 'new' ? null : Number(item);
  if (id !== null && (!/^\d+$/.test(item) || !Number.isSafeInteger(id) || id < 1)) notFound();

  return <>
    <PanelBreadcrumb title={id === null ? 'کالای خام جدید' : 'ویرایش کالای خام'}
      items={[{ label: 'کالاهای خام', href: PageUrls.WebsiteDashboard.CatalogRawProducts }]} />
    <RawCatalogForm key={item} id={id} />
  </>;
}
