import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsiteBlogList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("blog") };
}

export default async function WebsiteBlogPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("blog")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { label: t("blog") },
      ]} />
      <WebsiteBlogList />
    </>
  );
}
