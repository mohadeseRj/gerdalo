import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignPacks from "@/components/website-dashboard/DesignPacks";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_designpacksPage.title };

export default function DesignPacksPage() {
  const panelText = useTranslations("panel.grdlpnl_designpacksPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <DesignPacks />
  </>;
}
