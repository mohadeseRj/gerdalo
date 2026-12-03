"use client";

import { type ReactNode } from "react";
import { DirectionProvider } from "@/contexts/DirectionContext";
import { SiteSettingsProvider } from "@/contexts/SiteSettingsContext";
import WebsiteDashboardLayoutProvider from "@/providers/WebsiteDashboardLayoutProvider";
import WebsiteDashboardProtectedRoute from "@/components/WebsiteDashboardProtectedRoute";
import PanelMuiTheme from "@/components/panel/PanelMuiTheme";
import type { SEOSettings } from "@/types/seo";

interface WebsiteDashboardSectionLayoutProps {
  children: ReactNode;
  settings: SEOSettings | null;
}

export default function WebsiteDashboardSectionLayout({
  children,
  settings,
}: WebsiteDashboardSectionLayoutProps) {
  return (
    <DirectionProvider direction="rtl">
      <SiteSettingsProvider settings={settings}>
        <PanelMuiTheme>
          <WebsiteDashboardProtectedRoute>
            <WebsiteDashboardLayoutProvider>{children}</WebsiteDashboardLayoutProvider>
          </WebsiteDashboardProtectedRoute>
        </PanelMuiTheme>
      </SiteSettingsProvider>
    </DirectionProvider>
  );
}
