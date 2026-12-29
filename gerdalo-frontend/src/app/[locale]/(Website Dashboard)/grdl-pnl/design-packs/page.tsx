import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DesignPacks from "@/components/website-dashboard/DesignPacks";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "پک‌های طراحی" };

export default function DesignPacksPage() {
  return <>
    <PanelBreadcrumb title="پک‌های طراحی" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "پک‌های طراحی" },
    ]} />
    <DesignPacks />
  </>;
}
