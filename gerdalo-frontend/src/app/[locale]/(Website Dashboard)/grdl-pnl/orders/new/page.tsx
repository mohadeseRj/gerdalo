import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ManualOrder from "@/components/website-dashboard/orders/ManualOrder";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.orders_newPage.title };

export default function ManualOrderPage() {
  const panelText = useTranslations("panel.orders_newPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: panelText("label2") },
      { label: panelText("label3") },
    ]} />
    <ManualOrder />
  </>;
}
