import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsitePagesList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("pages") };
}

export default async function WebsitePagesPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("pages")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { label: t("pages") },
      ]} />
      <WebsitePagesList />
    </>
  );
}
