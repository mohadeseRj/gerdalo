import { redirect } from "next/navigation";
import { PageUrls } from "@/lib/pages";
import { getTranslations } from "next-intl/server";

export async function generateMetadata() {
  const t = await getTranslations("common.app.dashboard.metadata");
  return { title: t("seo") };
}

export default function SEOIndexPage() {
  redirect(PageUrls.WebsiteDashboard.SEOData);
}
