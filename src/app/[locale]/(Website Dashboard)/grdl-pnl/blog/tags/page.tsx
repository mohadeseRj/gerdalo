import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsiteBlogTagsList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("blogTags") };
}

export default async function WebsiteBlogTagsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("blogTags")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { label: t("tags") },
      ]} />
      <WebsiteBlogTagsList />
    </>
  );
}
