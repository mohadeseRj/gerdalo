import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PageUrls } from "@/lib/pages";
import SEOSettingsForm from "@/components/website-dashboard/seo/SEOSettingsForm";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("seoSettings") };
}

export default async function SEOSettingsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("seoSettings")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.SEO, label: t("seo") },
        { label: t("settings") },
      ]} />
      <SEOSettingsForm />
    </>
  );
}
