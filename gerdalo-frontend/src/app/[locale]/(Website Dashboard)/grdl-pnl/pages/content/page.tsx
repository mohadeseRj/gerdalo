import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import SiteContentAdmin from "@/components/website-dashboard/pages/SiteContentAdmin";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "متن و رسانهٔ خانه و فوتر" };

export default function SiteContentPage() {
  return <>
    <PanelBreadcrumb title="متن و رسانهٔ خانه و فوتر" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "خانه و فوتر" },
    ]} />
    <SiteContentAdmin />
  </>;
}
