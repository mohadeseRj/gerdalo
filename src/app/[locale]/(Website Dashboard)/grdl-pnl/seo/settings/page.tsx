import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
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
      <div className="breadcrumb-card">
        <h5>{t("seoSettings")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.SEO}>{t("seo")}</Link>
          </li>
          <li>{t("settings")}</li>
        </ul>
      </div>
      <SEOSettingsForm />
    </>
  );
}
