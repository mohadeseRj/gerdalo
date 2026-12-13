import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { Link } from "@/i18n/routing";
import { WebsiteBlogEdit } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("editBlog") };
}

export default async function WebsiteBlogEditPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t] = await Promise.all([params, getTranslations("common.app.dashboard")]);
  const numericId = parseInt(id, 10);
  if (isNaN(numericId)) {
    return (
      <div className="breadcrumb-card">
        <p>{t("invalidBlogId")}</p>
        <Link href={PageUrls.WebsiteDashboard.Blog}>{t("backToBlog")}</Link>
      </div>
    );
  }

  return (
    <>
      <PanelBreadcrumb title={t("editBlog")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { label: t("edit") },
      ]} />
      <WebsiteBlogEdit id={numericId} />
    </>
  );
}
