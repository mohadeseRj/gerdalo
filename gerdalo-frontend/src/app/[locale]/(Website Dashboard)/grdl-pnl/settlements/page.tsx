import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Settlements from "@/components/website-dashboard/Settlements";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_settlementsPage.title };

export default function SettlementsPage() {
  const panelText = useTranslations("panel.grdlpnl_settlementsPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <Settlements />
  </>;
}
