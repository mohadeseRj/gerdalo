import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { AddWebsiteAdmin } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("addAdmin") };
}

export default async function AddWebsiteAdminPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("addAdmin")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Admins, label: t("admins") },
        { label: t("addAdmin") },
      ]} />
      <AddWebsiteAdmin />
    </>
  );
}
