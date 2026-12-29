import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import LanguageSettings from "@/components/website-dashboard/LanguageSettings";
import MarketplaceSettings from "@/components/website-dashboard/MarketplaceSettings";
import { PageUrls } from "@/lib/pages";

export const metadata = { title: "تنظیمات" };

export default function SettingsPage() {
  return <>
    <PanelBreadcrumb title="تنظیمات" items={[
      { href: PageUrls.WebsiteDashboard.Base, label: "داشبورد", home: true },
      { label: "تنظیمات" },
    ]} />
    <MarketplaceSettings />
    <LanguageSettings />
  </>;
}
