import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Reports from "@/components/website-dashboard/Reports";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "گزارش‌ها" };

export default function ReportsPage() {
  return <>
    <PanelBreadcrumb title="گزارش‌ها" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "گزارش‌ها" },
    ]} />
    <Reports />
  </>;
}
