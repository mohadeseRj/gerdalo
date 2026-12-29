import { notFound } from "next/navigation";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import OrderDetail from "@/components/website-dashboard/orders/OrderDetail";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "سفارش" };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();

  return <>
    <PanelBreadcrumb title="سفارش" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: "سفارش‌ها" },
      { label: id.toLocaleString("fa-IR", { useGrouping: false }) },
    ]} />
    <OrderDetail id={id} />
  </>;
}
