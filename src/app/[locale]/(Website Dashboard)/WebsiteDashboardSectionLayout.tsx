"use client";

import React, { ReactNode, useMemo } from "react";
import { ThemeProvider as MuiThemeProvider } from "@mui/material/styles";
import CssBaseline from "@mui/material/CssBaseline";
import { useLocale } from "next-intl";
import { createDashboardTheme } from "@/themeWebsiteDashboard";
import { useThemeMode } from "@/contexts/ThemeContext";
import { DirectionProvider, useDirection } from "@/contexts/DirectionContext";
import { SiteSettingsProvider } from "@/contexts/SiteSettingsContext";
import { resolveTextDirection } from "@/lib/direction";
import WebsiteDashboardLayoutProvider from "@/providers/WebsiteDashboardLayoutProvider";
import WebsiteDashboardProtectedRoute from "@/components/WebsiteDashboardProtectedRoute";
import type { SEOSettings } from "@/types/seo";

interface WebsiteDashboardSectionLayoutProps {
  children: ReactNode;
  settings: SEOSettings | null;
}

function DashboardMuiTheme({ children }: { children: ReactNode }) {
  const { direction } = useDirection();
  const { isDarkMode } = useThemeMode();
  const theme = useMemo(
    () => createDashboardTheme(direction, isDarkMode ? "dark" : "light"),
    [direction, isDarkMode],
  );

  return (
    <MuiThemeProvider theme={theme}>
      <CssBaseline enableColorScheme />
      {children}
    </MuiThemeProvider>
  );
}

export default function WebsiteDashboardSectionLayout({
  children,
  settings,
}: WebsiteDashboardSectionLayoutProps) {
  const locale = useLocale();
  const direction = resolveTextDirection(settings?.text_direction, locale);

  return (
    <DirectionProvider direction={direction}>
      <SiteSettingsProvider settings={settings}>
        <DashboardMuiTheme>
          <WebsiteDashboardProtectedRoute>
            <WebsiteDashboardLayoutProvider>{children}</WebsiteDashboardLayoutProvider>
          </WebsiteDashboardProtectedRoute>
        </DashboardMuiTheme>
      </SiteSettingsProvider>
    </DirectionProvider>
  );
}
