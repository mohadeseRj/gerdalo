import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import CookiePolicyView from "@/components/website/CookiePolicyView";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getLocale();
  const t = await getTranslations({ locale, namespace: "common.cookie.policy" });
  return {
    title: t("title"),
    description: t("intro1"),
  };
}

export default function CookiePolicyPage() {
  return <CookiePolicyView />;
}
