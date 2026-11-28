import {getTranslations}from'next-intl/server';import {CatalogProductsAdmin}from'@/components/website-dashboard/catalog';
export async function generateMetadata(){const t=await getTranslations('common.catalogAdmin');return{title:t('products')}}
export default async function Page(){const t=await getTranslations('common.catalogAdmin');return <><div className="breadcrumb-card"><h5>{t('products')}</h5></div><CatalogProductsAdmin/></>}
