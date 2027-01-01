import { notFound } from "next/navigation";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import OrderDetail from "@/components/website-dashboard/orders/OrderDetail";
import { PageUrls } from "@/lib/pages";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.orders_idPage.title };

export default async function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();

  return <>
    <PanelBreadcrumb title={panelMessages.orders_idPage.title} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelMessages.orders_idPage.label, home: true },
      { href: PageUrls.WebsiteDashboard.Orders, label: panelMessages.orders_idPage.label2 },
      { label: id.toLocaleString("fa-IR", { useGrouping: false }) },
    ]} />
    <OrderDetail id={id} />
  </>;
}
