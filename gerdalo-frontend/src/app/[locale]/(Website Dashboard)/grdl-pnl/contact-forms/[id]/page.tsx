import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { Link } from "@/i18n/routing";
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
      <PanelBreadcrumb title={t("contact")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.ContactForms, label: t("contactForms") },
        { label: t("view") },
      ]} />
      <WebsiteContactDetail id={numericId} />
    </>
  );
}
