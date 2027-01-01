import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Reports from "@/components/website-dashboard/Reports";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_reportsPage.title };

export default function ReportsPage() {
  const panelText = useTranslations("panel.grdlpnl_reportsPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <Reports />
  </>;
}
