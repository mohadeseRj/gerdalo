import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
import { WebsiteBlogCategoriesList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("blogCategories") };
}

export default async function WebsiteBlogCategoriesPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <div className="breadcrumb-card">
        <h5>{t("blogCategories")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.Blog}>{t("blog")}</Link>
          </li>
          <li>{t("categories")}</li>
        </ul>
      </div>
      <WebsiteBlogCategoriesList />
    </>
  );
}
