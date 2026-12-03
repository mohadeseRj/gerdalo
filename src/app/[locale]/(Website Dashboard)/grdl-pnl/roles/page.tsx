import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { RolesList } from "@/components/website-dashboard/rbac";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("roles") };
}

export default async function RolesPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("roles")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { label: t("roles") },
      ]} />
      <RolesList />
    </>
  );
}
