import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import OrdersList from "@/components/website-dashboard/orders/OrdersList";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_ordersPage.title };

export default function OrdersPage() {
  const panelText = useTranslations("panel.grdlpnl_ordersPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <OrdersList />
  </>;
}
