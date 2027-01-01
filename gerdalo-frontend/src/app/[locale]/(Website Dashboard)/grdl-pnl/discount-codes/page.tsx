import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DiscountCodes from "@/components/website-dashboard/DiscountCodes";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_discountcodesPage.title };

export default function DiscountCodesPage() {
  const panelText = useTranslations("panel.grdlpnl_discountcodesPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <DiscountCodes />
  </>;
}
