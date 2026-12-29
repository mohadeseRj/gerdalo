import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import ReviewQueue from "@/components/website-dashboard/ReviewQueue";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "دیدگاه‌ها و پرسش‌ها" };

export default function ReviewsPage() {
  return <>
    <PanelBreadcrumb title="دیدگاه‌ها و پرسش‌ها" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "دیدگاه‌ها و پرسش‌ها" },
    ]} />
    <ReviewQueue />
  </>;
}
