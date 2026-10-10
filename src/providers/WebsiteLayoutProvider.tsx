"use client";

import React, { ReactNode } from "react";
import Box from "@mui/material/Box";
import { PublicHeader, PublicFooter } from "@/components/website";
import { CONTENT_MAX_WIDTH } from "@/components/website/GerdaloUI";
import { useTranslations } from "next-intl";

interface WebsiteLayoutProviderProps {
  children: ReactNode;
}

/**
 * Layout provider for the Website route group (public marketing site).
 * Renders header, main content area, and footer on all pages including the homepage.
 */
export default function WebsiteLayoutProvider({ children }: WebsiteLayoutProviderProps) {
  const t = useTranslations("common.shared");

  return (
    <Box
      sx={{
        display: "flex",
        flexDirection: "column",
        minHeight: "100vh",
        width: "100%",
        maxWidth: CONTENT_MAX_WIDTH,
        mx: "auto",
        overflowX: "clip",
      }}
    >
      <PublicHeader />
      <Box
        component="main"
        sx={{ flex: 1, minWidth: 0, maxWidth: "100%", overflowX: "clip" }}
        role="main"
        aria-label={t("accessibility.mainContent")}
      >
        {children}
      </Box>
      <PublicFooter />
    </Box>
  );
}
