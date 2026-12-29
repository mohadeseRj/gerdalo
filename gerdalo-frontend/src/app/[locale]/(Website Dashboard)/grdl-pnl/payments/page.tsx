import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Payments from "@/components/website-dashboard/Payments";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "پرداخت‌ها" };

export default function PaymentsPage() {
  return <>
    <PanelBreadcrumb title="پرداخت‌ها" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "پرداخت‌ها" },
    ]} />
    <Payments />
  </>;
}
