import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ManualOrder from "@/components/website-dashboard/orders/ManualOrder";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "ثبت دستی سفارش" };

export default function ManualOrderPage() {
  return <>
    <PanelBreadcrumb title="ثبت دستی سفارش" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: "سفارش‌ها" },
      { label: "ثبت دستی" },
    ]} />
    <ManualOrder />
  </>;
}
