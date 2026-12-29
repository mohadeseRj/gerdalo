import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Printers from "@/components/website-dashboard/orders/Printers";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "چاپخانه‌ها" };

export default function PrintersPage() {
  return <>
    <PanelBreadcrumb title="چاپخانه‌ها" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: "سفارش‌ها" },
      { label: "چاپخانه‌ها" },
    ]} />
    <Printers />
  </>;
}
