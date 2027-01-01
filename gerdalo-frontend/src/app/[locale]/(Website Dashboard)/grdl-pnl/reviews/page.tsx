import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ReviewQueue from "@/components/website-dashboard/ReviewQueue";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_reviewsPage.title };

export default function ReviewsPage() {
  const panelText = useTranslations("panel.grdlpnl_reviewsPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <ReviewQueue />
  </>;
}
