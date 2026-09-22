import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
import { WebsiteContactDetail } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("contact") };
}

export default async function WebsiteContactDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t] = await Promise.all([params, getTranslations("common.app.dashboard")]);
  const numericId = parseInt(id, 10);
  if (isNaN(numericId)) {
    return (
      <div className="breadcrumb-card">
        <p>{t("invalidContactId")}</p>
        <Link href={PageUrls.WebsiteDashboard.ContactForms}>{t("backToContactForms")}</Link>
      </div>
    );
  }

  return (
    <>
      <div className="breadcrumb-card">
        <h5>{t("contact")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.ContactForms}>{t("contactForms")}</Link>
          </li>
          <li>{t("view")}</li>
        </ul>
      </div>
      <WebsiteContactDetail id={numericId} />
    </>
  );
}
