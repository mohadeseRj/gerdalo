import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ShippingMethods from "@/components/website-dashboard/ShippingMethods";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_shippingPage.title };

export default function ShippingPage() {
  const panelText = useTranslations("panel.grdlpnl_shippingPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <ShippingMethods />
  </>;
}
