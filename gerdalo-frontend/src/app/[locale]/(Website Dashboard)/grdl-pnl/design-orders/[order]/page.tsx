import { notFound } from "next/navigation";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignOrder from "@/components/website-dashboard/design/DesignOrder";
import { PageUrls } from "@/lib/pages";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.designorders_orderPage.title };

export default async function DesignOrderPage({ params }: { params: Promise<{ order: string }> }) {
  const id = Number((await params).order);
  if (!Number.isInteger(id) || id < 1) notFound();

  return <>
    <PanelBreadcrumb title={panelMessages.designorders_orderPage.title} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelMessages.designorders_orderPage.label, home: true },
      { href: PageUrls.WebsiteDashboard.DesignOrders, label: panelMessages.designorders_orderPage.label2 },
      { label: id.toLocaleString("fa-IR", { useGrouping: false }) },
    ]} />
    <DesignOrder id={id} />
  </>;
}
