import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import SiteContentAdmin from "@/components/website-dashboard/pages/SiteContentAdmin";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.pages_contentPage.title };

export default function SiteContentPage() {
  const panelText = useTranslations("panel.pages_contentPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("label2") },
    ]} />
    <SiteContentAdmin />
  </>;
}
