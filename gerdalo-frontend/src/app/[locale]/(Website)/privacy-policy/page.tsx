import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import PrivacyPolicyPageClient from "@/components/website/privacy/PrivacyPolicyPageClient";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "common.website.privacy" });
  return {
    title: t("metaTitle"),
    description: t("metaDescription"),
  };
}

export default function PrivacyPolicyPage() {
  return <PrivacyPolicyPageClient />;
}
