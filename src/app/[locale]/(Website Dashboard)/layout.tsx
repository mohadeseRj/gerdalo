import "../../../../styles/left-sidebar-menu.css";
import "../../../../styles/top-navbar.css";
import React from "react";
import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, setRequestLocale } from "next-intl/server";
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
  setRequestLocale("fa");
  const [settings, messages] = await Promise.all([fetchSiteSettings("fa"), getMessages({ locale: "fa" })]);

  return (
    <NextIntlClientProvider locale="fa" messages={messages}>
      <div lang="fa" dir="rtl">
        <WebsiteDashboardSectionLayout settings={settings}>
          {children}
        </WebsiteDashboardSectionLayout>
      </div>
    </NextIntlClientProvider>
  );
}
