import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { LanguagesAdmin } from '@/components/website-dashboard';
import { getTranslations } from 'next-intl/server';
export async function generateMetadata(){const t=await getTranslations('common.catalogAdmin');return{title:t('languages')}}
export default async function Page(){const t=await getTranslations('common.catalogAdmin');return <><PanelBreadcrumb title={t('languages')} /><LanguagesAdmin/></>}
