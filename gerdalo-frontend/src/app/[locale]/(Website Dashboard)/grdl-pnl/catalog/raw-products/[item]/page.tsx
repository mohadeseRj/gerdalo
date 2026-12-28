import { notFound } from 'next/navigation';
import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import RawCatalogForm from '@/components/website-dashboard/catalog/raw/RawCatalogForm';
import PriceTables from '@/components/website-dashboard/catalog/prices/PriceTables';
import CatalogBulk from '@/components/website-dashboard/catalog/bulk/CatalogBulk';
import EditorTools from '@/components/website-dashboard/catalog/EditorTools';
import CatalogDiscounts from '@/components/website-dashboard/catalog/bulk/CatalogDiscounts';
import RestockDemand from '@/components/website-dashboard/catalog/RestockDemand';
import ProductPages from '@/components/website-dashboard/catalog/ProductPages';
import { PageUrls } from '@/lib/pages';

export const metadata = { title: 'کالای خام' };

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  if (item === 'editor-tools') return <><PanelBreadcrumb title="ابزارهای ادیتور" /><EditorTools /></>;
  if (item === 'bulk') return <><PanelBreadcrumb title="قیمت و موجودی گروهی" /><CatalogBulk /></>;
  if (item === 'discounts') return <><PanelBreadcrumb title="تخفیف محصول" /><CatalogDiscounts /></>;
  if (item === 'demand') return <><PanelBreadcrumb title="درخواست‌های خبرم کن" /><RestockDemand /></>;
  if (item === 'pages') return <><PanelBreadcrumb title="صفحه‌های محصول" /><ProductPages /></>;
  if (item === 'prices') return <><PanelBreadcrumb title="جدول‌های قیمت" /><PriceTables /></>;
  const id = item === 'new' ? null : Number(item);
  if (id !== null && (!/^\d+$/.test(item) || !Number.isSafeInteger(id) || id < 1)) notFound();

  return <>
    <PanelBreadcrumb title={id === null ? 'کالای خام جدید' : 'ویرایش کالای خام'}
      items={[{ label: 'کالاهای خام', href: PageUrls.WebsiteDashboard.CatalogRawProducts }]} />
    <RawCatalogForm key={item} id={id} />
  </>;
}
