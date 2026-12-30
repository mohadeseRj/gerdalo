"use client";

import React, { ReactNode } from "react";
import Box from "@mui/material/Box";
import { useTranslations } from "next-intl";
import { PublicHeader, PublicFooter } from "@/components/website";
import CheckoutHeader from "@/components/website/checkout/CheckoutHeader";
import { usePathname } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";

interface WebsiteLayoutProviderProps {
  children: ReactNode;
  activeLocales: string[];
}

/**
 * Layout provider for the Website route group (public marketing site).
 * Renders header, main content area, and footer on all pages including the homepage.
 * Width is full viewport; sections constrain themselves via contentContainerSx.
 * Header is fixed/overlay; homepage hero starts at the top edge under it.
 */
export default function WebsiteLayoutProvider({ children, activeLocales }: WebsiteLayoutProviderProps) {
  const t = useTranslations("common.shared");
  const pathname = usePathname();
  const isHome = pathname === PageUrls.Website.Home;
  // From shipping on there is only the simple header: no footer and no bottom bar (F-230).
  if (pathname.startsWith("/checkout/")) {
    return (
      <Box sx={{ display: "flex", flexDirection: "column", minHeight: "100vh" }}>
        <CheckoutHeader />
        <Box component="main" sx={{ flex: 1, minWidth: 0 }} role="main" aria-label={t("accessibility.mainContent")}>
          {children}
        </Box>
      </Box>
    );
  }

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        pb: pathname.replace(/\/$/, "") === "/login" ? 0 : { xs: "calc(60px + env(safe-area-inset-bottom))", lg: 0 },
        width: "100%",
        maxWidth: "100%",
        overflowX: "clip",
      }}
    >
      <PublicHeader activeLocales={activeLocales} />
      <Box
        component="main"
        sx={{
          flex: 1,
          minWidth: 0,
          maxWidth: "100%",
          overflowX: "clip",
          pt: isHome ? 0 : { xs: "58px", md: "66px" },
        }}
        role="main"
        aria-label={t("accessibility.mainContent")}
      >
        {children}
      </Box>
      <PublicFooter />
    </Box>
  );
}
