import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Printers from "@/components/website-dashboard/orders/Printers";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.orders_printersPage.title };

export default function PrintersPage() {
  const panelText = useTranslations("panel.orders_printersPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: panelText("label2") },
      { label: panelText("title") },
    ]} />
    <Printers />
  </>;
}
