import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import Settlements from "@/components/website-dashboard/Settlements";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "تسویهٔ طراحان" };

export default function SettlementsPage() {
  return <>
    <PanelBreadcrumb title="تسویهٔ طراحان" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "تسویهٔ طراحان" },
    ]} />
    <Settlements />
  </>;
}
