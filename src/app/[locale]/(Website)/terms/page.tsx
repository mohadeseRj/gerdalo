import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import TermsOfServicePageClient from "@/components/website/terms/TermsOfServicePageClient";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "common.website.terms" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function TermsOfServicePage() {
  return <TermsOfServicePageClient />;
}
