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
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.rawproducts_itemPage.title };

export default async function Page({ params }: { params: Promise<{ item: string }> }) {
  const { item } = await params;
  if (item === 'editor-tools') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title2} /><EditorTools /></>;
  if (item === 'bulk') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title3} /><CatalogBulk /></>;
  if (item === 'discounts') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title4} /><CatalogDiscounts /></>;
  if (item === 'demand') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title5} /><RestockDemand /></>;
  if (item === 'pages') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title6} /><ProductPages /></>;
  if (item === 'prices') return <><PanelBreadcrumb title={panelMessages.rawproducts_itemPage.title7} /><PriceTables /></>;
  const id = item === 'new' ? null : Number(item);
  if (id !== null && (!/^\d+$/.test(item) || !Number.isSafeInteger(id) || id < 1)) notFound();

  return <>
    <PanelBreadcrumb title={id === null ? panelMessages.rawproducts_itemPage.title8 : panelMessages.rawproducts_itemPage.title9}
      items={[{ label: panelMessages.rawproducts_itemPage.label, href: PageUrls.WebsiteDashboard.CatalogRawProducts }]} />
    <RawCatalogForm key={item} id={id} />
  </>;
}
