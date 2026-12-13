import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { WebsiteContactsList } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("contactForms") };
}

export default async function WebsiteContactFormsPage() {
  const t = await getTranslations("common.app.dashboard");
  return (
    <>
      <PanelBreadcrumb title={t("contactForms")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { label: t("contactForms") },
      ]} />
      <WebsiteContactsList />
    </>
  );
}
