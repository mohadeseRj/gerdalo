import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import OrdersList from "@/components/website-dashboard/orders/OrdersList";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "سفارش‌ها" };

export default function OrdersPage() {
  return <>
    <PanelBreadcrumb title="سفارش‌ها" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "سفارش‌ها" },
    ]} />
    <OrdersList />
  </>;
}
