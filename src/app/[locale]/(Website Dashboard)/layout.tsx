import "../../../../styles/left-sidebar-menu.css";
import "../../../../styles/top-navbar.css";
import React from "react";
import type { Metadata } from "next";
import { getLocale } from "next-intl/server";
import { fetchSiteSettings } from "@/lib/site-settings-server";
import WebsiteDashboardSectionLayout from "./WebsiteDashboardSectionLayout";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function WebsiteDashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const settings = await fetchSiteSettings(locale);

  return (
    <WebsiteDashboardSectionLayout settings={settings}>
      {children}
    </WebsiteDashboardSectionLayout>
  );
}
