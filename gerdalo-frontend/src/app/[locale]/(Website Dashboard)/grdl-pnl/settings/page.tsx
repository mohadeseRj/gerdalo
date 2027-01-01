import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import LanguageSettings from "@/components/website-dashboard/LanguageSettings";
import MarketplaceSettings from "@/components/website-dashboard/MarketplaceSettings";
import { PageUrls } from "@/lib/pages";
import { useTranslations } from "next-intl";
import panelMessages from "@/dictionaries/fa/panel.json";

export const metadata = { title: panelMessages.grdlpnl_settingsPage.title };

export default function SettingsPage() {
  const panelText = useTranslations("panel.grdlpnl_settingsPage");
  return <>
    <PanelBreadcrumb title={panelText("title")} items={[
      { href: PageUrls.WebsiteDashboard.Base, label: panelText("label"), home: true },
      { label: panelText("title") },
    ]} />
    <MarketplaceSettings />
    <LanguageSettings />
  </>;
}
