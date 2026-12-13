import PanelBreadcrumb from "@/components/panel/PanelBreadcrumb";
import { Link } from "@/i18n/routing";
import { WebsiteBlogCommentDetail } from "@/components/website-dashboard";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("comment") };
}

export default async function WebsiteBlogCommentDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, t] = await Promise.all([params, getTranslations("common.app.dashboard")]);
  const numericId = parseInt(id, 10);
  if (isNaN(numericId)) {
    return (
      <div className="breadcrumb-card">
        <p>{t("invalidCommentId")}</p>
        <Link href={PageUrls.WebsiteDashboard.BlogComments}>{t("backToComments")}</Link>
      </div>
    );
  }

  return (
    <>
      <PanelBreadcrumb title={t("comment")} items={[
        { href: PageUrls.WebsiteDashboard.Base, label: t("dashboard"), home: true },
        { href: PageUrls.WebsiteDashboard.Blog, label: t("blog") },
        { href: PageUrls.WebsiteDashboard.BlogComments, label: t("comments") },
        { label: t("view") },
      ]} />
      <WebsiteBlogCommentDetail id={numericId} />
    </>
  );
}
