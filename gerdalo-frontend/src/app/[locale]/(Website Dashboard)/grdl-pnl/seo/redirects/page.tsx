import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { PageUrls } from "@/lib/pages";
import SEORedirectsList from "@/components/website-dashboard/seo/SEORedirectsList";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("seoRedirects") };
}

export default async function SEORedirectsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("redirects")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.SEO, label: t("seo") },
        { label: t("redirects") },
      ]} />
      <SEORedirectsList />
    </>
  );
}
