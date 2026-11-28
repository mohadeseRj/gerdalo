import { CatalogCategoriesAdmin } from '@/components/website-dashboard';
import { getTranslations } from 'next-intl/server';
export async function generateMetadata(){const t=await getTranslations('common.catalogAdmin');return{title:t('categories')}}
export default async function Page(){const t=await getTranslations('common.catalogAdmin');return <><div className="breadcrumb-card"><h5>{t('categories')}</h5></div><CatalogCategoriesAdmin/></>}
