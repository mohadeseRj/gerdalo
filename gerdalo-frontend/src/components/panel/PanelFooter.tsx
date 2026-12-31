"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";

import { useSiteSettings } from "@/contexts/SiteSettingsContext";

export default function PanelFooter({ studio }: { studio?: boolean }) {
  const { settings } = useSiteSettings();
  const t = useTranslations("common.dashboard");
  const sitename = settings?.sitename?.trim() || t("footer.defaultSiteName");

  if (studio) return <Typography component="footer" variant="body2" color="text.secondary" textAlign="center">
    {sitename} © {new Date().getFullYear()}
  </Typography>;
  return (
    <Box
      className="footer-area"
      sx={{
        textAlign: "center",
        bgcolor: "background.paper",
        borderRadius: "7px 7px 0 0",
        padding: "20px 25px",
      }}
    >
      <Typography variant="body2" color="text.secondary">
        {sitename} © {new Date().getFullYear()}
      </Typography>
    </Box>
  );
}
