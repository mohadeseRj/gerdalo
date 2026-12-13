import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsiteBlogCommentsList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("blogComments") };
}

export default async function WebsiteBlogCommentsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("blogComments")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { label: t("comments") },
      ]} />
      <WebsiteBlogCommentsList />
    </>
  );
}
