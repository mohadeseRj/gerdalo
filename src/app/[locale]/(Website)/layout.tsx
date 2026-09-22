import React from "react";
import { getLocale } from "next-intl/server";
import { WebsiteSectionLayout } from "@/components/website";
import { ConsentInitializer, CookieBanner } from "@/lib/cookie/index";
import { fetchSiteSettings } from "@/lib/site-settings-server";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const settings = await fetchSiteSettings(locale);

  return (
    <WebsiteSectionLayout settings={settings}>
      {children}
      <ConsentInitializer />
      <CookieBanner />
    </WebsiteSectionLayout>
  );
}
