import PanelBreadcrumb from '@/components/panel/PanelBreadcrumb';
import RawCatalogList from '@/components/website-dashboard/catalog/raw/RawCatalogList';
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.catalog_rawproductsPage.title };

export default function Page() {
  const panelText = useTranslations("panel.catalog_rawproductsPage");
  return <><PanelBreadcrumb title={panelText("title")} /><RawCatalogList /></>;
}
