import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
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
      <div className="breadcrumb-card">
        <h5>{t("admins")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>{t("admins")}</li>
        </ul>
      </div>
      <WebsiteAdminsList />
    </>
  );
}
