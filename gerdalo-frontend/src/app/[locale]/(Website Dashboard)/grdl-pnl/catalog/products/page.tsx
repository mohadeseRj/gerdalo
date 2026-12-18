import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import {getTranslations}from'next-intl/server';import {CatalogProductsAdmin}from'@/components/website-dashboard/catalog';
export async function generateMetadata(){const t=await getTranslations('common.dashboard.sidebar');return{title:t('catalogProducts')}}
export default async function Page({searchParams}: {searchParams: Promise<{designer_id?: string; product_id?: string}>}) {
  const t = await getTranslations('common.dashboard.sidebar');
  const {designer_id, product_id} = await searchParams;
  const designerId = typeof designer_id === 'string' && /^[1-9]\d*$/.test(designer_id) ? designer_id : undefined;
  const productId = typeof product_id === 'string' && /^[1-9]\d*$/.test(product_id) ? product_id : undefined;
  return <><PanelBreadcrumb title={t('catalogProducts')} /><CatalogProductsAdmin designerId={designerId} productId={productId}/></>;
}
