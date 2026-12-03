import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { RoleForm } from "@/components/website-dashboard/rbac";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("editRole") };
}

export default async function EditRolePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const roleId = Number(id);
  const t = await getTranslations("common.app.dashboard");

  if (!Number.isFinite(roleId) || roleId <= 0) {
    return <p>{t("invalidRoleId")}</p>;
  }

  return (
    <>
      <PanelBreadcrumb title={t("editRole")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Roles, label: t("roles") },
        { label: t("editRole") },
      ]} />
      <RoleForm roleId={roleId} />
    </>
  );
}
