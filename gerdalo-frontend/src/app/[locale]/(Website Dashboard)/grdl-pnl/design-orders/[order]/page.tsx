import { notFound } from "next/navigation";
import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignOrder from "@/components/website-dashboard/design/DesignOrder";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "پروندهٔ طراحی" };

export default async function DesignOrderPage({ params }: { params: Promise<{ order: string }> }) {
  const id = Number((await params).order);
  if (!Number.isInteger(id) || id < 1) notFound();

  return <>
    <PanelBreadcrumb title="پروندهٔ طراحی" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { href: PageUrls.WebsiteDashboard.DesignOrders, label: "سفارش‌های طراحی" },
      { label: id.toLocaleString("fa-IR", { useGrouping: false }) },
    ]} />
    <DesignOrder id={id} />
  </>;
}
