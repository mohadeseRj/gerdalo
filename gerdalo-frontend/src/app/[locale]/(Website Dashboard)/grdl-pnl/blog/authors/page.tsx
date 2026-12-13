import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import WebsiteBlogAuthorsList from "@/components/website-dashboard/blog/WebsiteBlogAuthorsList";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("blogAuthors") };
}

export default async function WebsiteBlogAuthorsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("blogAuthors")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { label: t("authors") },
      ]} />
      <WebsiteBlogAuthorsList />
    </>
  );
}
