import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsiteAdminsList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("admins") };
}

export default async function WebsiteAdminsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("admins")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { label: t("admins") },
      ]} />
      <WebsiteAdminsList />
    </>
  );
}
