import { getLocale, getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import DesignSystemPage from "@/components/website/ui/DesignSystemPage";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "common.website.designSystem" });
  return {
    title: t("metaTitle"),
    robots: { index: false, follow: false },
  };
}

export default function UiPage() {
  return <DesignSystemPage />;
}
