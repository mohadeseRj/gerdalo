import React from "react";
import { getLocale } from "next-intl/server";
import { WebsiteSectionLayout } from "@/components/website";
import { ConsentInitializer, CookieBanner } from "@/lib/cookie/index";
import { fetchActivePublicLocales } from "@/lib/public-languages";
import { fetchSiteSettings } from "@/lib/site-settings-server";

export default async function PublicLayout({ children }: { children: React.ReactNode }) {
  const locale = await getLocale();
  const [settings, activeLocales] = await Promise.all([fetchSiteSettings(locale), fetchActivePublicLocales()]);

  return (
    <WebsiteSectionLayout settings={settings} activeLocales={activeLocales}>
      {children}
      <ConsentInitializer />
      <CookieBanner />
    </WebsiteSectionLayout>
  );
}
