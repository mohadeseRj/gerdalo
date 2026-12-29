import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ShippingMethods from "@/components/website-dashboard/ShippingMethods";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "ارسال" };

export default function ShippingPage() {
  return <>
    <PanelBreadcrumb title="ارسال" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "ارسال" },
    ]} />
    <ShippingMethods />
  </>;
}
