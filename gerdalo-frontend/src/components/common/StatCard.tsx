"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { Link } from "@/i18n/routing";
import { useThemeMode } from "@/contexts/ThemeContext";
import { DARK_MODE } from "@/lib/dark-mode-colors";

export interface DashboardStatCardProps {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  href?: string;
  subtitle?: string;
}

/**
 * Reusable stat card for dashboard overviews (main and website dashboard).
 */
export function StatCard({ label, value, icon, href, subtitle }: DashboardStatCardProps) {
  const { isDarkMode } = useThemeMode();

  const content = (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1.5,
        px: 2.5,
        py: 2,
        bgcolor: isDarkMode ? DARK_MODE.cardBg : "background.paper",
        border: "1px solid",
        borderColor: isDarkMode ? DARK_MODE.border : "divider",
        borderRadius: 2,
        minHeight: 72,
        height: "100%",
        ...(href && {
          cursor: "pointer",
          textDecoration: "none",
          color: "inherit",
          "&:hover": { bgcolor: isDarkMode ? DARK_MODE.secondary : "action.hover" },
        }),
      }}
    >
      <Box sx={{ color: "primary.main", display: "flex", alignItems: "center" }}>{icon}</Box>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ fontSize: "1.25rem", fontWeight: 700, color: "text.primary", lineHeight: 1.2 }}>
          {value}
        </Typography>
        <Typography
          sx={{
            fontSize: "0.75rem",
            color: "text.secondary",
            fontWeight: 500,
            textTransform: "uppercase",
            letterSpacing: "0.04em",
          }}
        >
          {label}
        </Typography>
        {subtitle && (
          <Typography variant="caption" color="text.disabled" sx={{ display: "block", mt: 0.25 }}>
            {subtitle}
          </Typography>
        )}
      </Box>
    </Box>
  );

  if (href) {
    return (
      <Link href={href} className="rmui-card" style={{ flex: 1, minWidth: 120, textDecoration: "none" }}>
        {content}
      </Link>
    );
  }
  return (
    <Box className="rmui-card" sx={{ flex: 1, minWidth: 120 }}>
      {content}
    </Box>
  );
}
