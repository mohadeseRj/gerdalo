import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignOrders from "@/components/website-dashboard/design/DesignOrders";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_designordersPage.title };

export default function DesignOrdersPage() {
  const panelText = useTranslations("panel.grdlpnl_designordersPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <DesignOrders />
  </>;
}
