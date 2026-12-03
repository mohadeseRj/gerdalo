import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { RoleForm } from "@/components/website-dashboard/rbac";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("addRole") };
}

export default async function AddRolePage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("addRole")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Roles, label: t("roles") },
        { label: t("addRole") },
      ]} />
      <RoleForm />
    </>
  );
}
