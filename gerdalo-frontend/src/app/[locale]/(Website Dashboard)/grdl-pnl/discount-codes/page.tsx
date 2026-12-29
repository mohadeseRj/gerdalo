import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import DiscountCodes from "@/components/website-dashboard/DiscountCodes";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "کد تخفیف" };

export default function DiscountCodesPage() {
  return <>
    <PanelBreadcrumb title="کد تخفیف" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "کد تخفیف" },
    ]} />
    <DiscountCodes />
  </>;
}
