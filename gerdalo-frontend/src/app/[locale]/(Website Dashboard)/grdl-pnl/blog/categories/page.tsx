import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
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
      <PanelBreadcrumb title={t("blogCategories")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { label: t("categories") },
      ]} />
      <WebsiteBlogCategoriesList />
    </>
  );
}
