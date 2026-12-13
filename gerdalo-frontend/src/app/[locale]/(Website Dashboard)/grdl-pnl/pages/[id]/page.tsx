import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { Link } from "@/i18n/routing";
import { WebsitePageEdit } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("editPage") };
}

export default async function WebsitePageEditPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t] = await Promise.all([params, getTranslations("common.app.dashboard")]);
  const numericId = parseInt(id, 10);
  if (isNaN(numericId)) {
    return (
      <div className="breadcrumb-card">
        <p>{t("invalidPageId")}</p>
        <Link href={PageUrls.WebsiteDashboard.Pages}>{t("backToPages")}</Link>
      </div>
    );
  }

  return (
    <>
      <PanelBreadcrumb title={t("editPage")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Pages, label: t("pages") },
        { label: t("edit") },
      ]} />
      <WebsitePageEdit id={numericId} />
    </>
  );
}
