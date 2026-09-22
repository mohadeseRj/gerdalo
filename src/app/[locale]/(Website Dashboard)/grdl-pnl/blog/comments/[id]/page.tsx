import { Link } from "@/i18n/routing";
import { BreadcrumbHomeIcon } from "@/components/common/BreadcrumbHomeIcon";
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
      <div className="breadcrumb-card">
        <h5>{t("comment")}</h5>
        <ul className="breadcrumb">
          <li>
            <Link href={PageUrls.WebsiteDashboard.Base}>
              <BreadcrumbHomeIcon />
              {t("dashboard")}
            </Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.Blog}>{t("blog")}</Link>
          </li>
          <li>
            <Link href={PageUrls.WebsiteDashboard.BlogComments}>{t("comments")}</Link>
          </li>
          <li>{t("view")}</li>
        </ul>
      </div>
      <WebsiteBlogCommentDetail id={numericId} />
    </>
  );
}
