"use client";

import React, { useMemo } from "react";
import { ThemeProvider } from "@mui/material/styles";
import { useLocale } from "next-intl";
import { SiteSettingsProvider } from "@/contexts/SiteSettingsContext";
import { DirectionProvider } from "@/contexts/DirectionContext";
import { createAppTheme } from "@/lib/create-app-theme";
import { useThemeMode } from "@/contexts/ThemeContext";
import { WishlistProvider } from "@/contexts/WishlistContext";
import { CartProvider } from "@/contexts/CartContext";
import { MarketplaceNotificationsProvider } from "@/contexts/MarketplaceNotificationsContext";
import { resolveTextDirection } from "@/lib/direction";
import WebsiteLayoutProvider from "@/providers/WebsiteLayoutProvider";
import type { SEOSettings } from "@/types/seo";

interface WebsiteSectionLayoutProps {
  children: React.ReactNode;
  settings: SEOSettings | null;
  activeLocales: string[];
}

export default function WebsiteSectionLayout({ children, settings, activeLocales }: WebsiteSectionLayoutProps) {
  const locale = useLocale();
  const { isDarkMode } = useThemeMode();
  const direction = resolveTextDirection(settings?.text_direction, locale);
  const theme = useMemo(
    () => createAppTheme(settings?.theme_colors ?? null, direction, isDarkMode ? "dark" : "light"),
    [settings?.theme_colors, direction, isDarkMode],
  );

  return (
    <DirectionProvider direction={direction}>
      <SiteSettingsProvider settings={settings}>
        <ThemeProvider theme={theme}>
          <WishlistProvider>
            <CartProvider>
              <MarketplaceNotificationsProvider>
                <WebsiteLayoutProvider activeLocales={activeLocales}>{children}</WebsiteLayoutProvider>
              </MarketplaceNotificationsProvider>
            </CartProvider>
          </WishlistProvider>
        </ThemeProvider>
      </SiteSettingsProvider>
    </DirectionProvider>
  );
}
