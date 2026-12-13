import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PageUrls } from "@/lib/pages";
import SEODataList from "@/components/website-dashboard/seo/SEODataList";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("seoData") };
}

export default async function SEODataPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("seoData")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.SEO, label: t("seo") },
        { label: t("seoData") },
      ]} />
      <SEODataList />
    </>
  );
}
