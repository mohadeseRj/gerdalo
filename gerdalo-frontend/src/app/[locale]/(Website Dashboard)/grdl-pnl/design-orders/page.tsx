import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignOrders from "@/components/website-dashboard/design/DesignOrders";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "سفارش‌های طراحی" };

export default function DesignOrdersPage() {
  return <>
    <PanelBreadcrumb title="سفارش‌های طراحی" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "سفارش‌های طراحی" },
    ]} />
    <DesignOrders />
  </>;
}
