import React from "react";
import type { Metadata } from "next";
import Box from "@mui/material/Box";
import { getLocale } from "next-intl/server";
import { SiteSettingsProvider } from "@/contexts/SiteSettingsContext";
import { fetchSiteSettings } from "@/lib/site-settings-server";
import { SOFT } from "@/components/website/GerdaloUI";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default async function AuthenticationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await getLocale();
  const settings = await fetchSiteSettings(locale);

  return (
    <SiteSettingsProvider settings={settings}>
      <Box
        sx={{
          minHeight: "100vh",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: { xs: "flex-start", md: "center" },
          bgcolor: { xs: SOFT, md: "background.default" },
          overflowX: "hidden",
        }}
      >
        <Box sx={{ width: "100%" }}>{children}</Box>
      </Box>
    </SiteSettingsProvider>
  );
}
