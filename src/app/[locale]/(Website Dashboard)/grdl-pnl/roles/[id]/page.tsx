import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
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
      <div className="breadcrumb-card">
        <h5>{t("editRole")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.Roles}>{t("roles")}</Link>
          </li>
          <li>{t("editRole")}</li>
        </ul>
      </div>
      <RoleForm roleId={roleId} />
    </>
  );
}
