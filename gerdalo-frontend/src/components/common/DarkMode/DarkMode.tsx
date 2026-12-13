"use client";

import React from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import LightModeIcon from "@mui/icons-material/LightMode";
import DarkModeOutlinedIcon from "@mui/icons-material/DarkModeOutlined";
import { useTranslations } from "next-intl";
import { useThemeMode } from "@/contexts/ThemeContext";

type DarkModeProps = {
  variant?: "public" | "dashboard";
};

const DarkMode: React.FC<DarkModeProps> = ({ variant = "dashboard" }) => {
  const { isDarkMode, toggleDarkMode } = useThemeMode();
  const t = useTranslations(variant === "public" ? "common.website.header" : "common.navbar.tooltips");
  const label = isDarkMode ? t("toggleLight") : t("toggleDark");
  const isPublic = variant === "public";

  return (
    <Tooltip title={label} arrow>
      <IconButton
        className={`th-toggle-mode ${isPublic ? "th-toggle-mode--public" : "dashboard-header-chrome"} ${isDarkMode ? "active" : ""}`}
        onClick={toggleDarkMode}
        aria-label={label}
        color="inherit"
        size="small"
        sx={{
          width: 40,
          height: 40,
          position: "relative",
          color: isPublic ? "var(--ink-900)" : "var(--yellow-600)",
          "& .th-toggle-mode-icon": {
            position: "absolute",
            transition: "opacity 0.2s",
            fontSize: "1.25rem",
          },
        }}>
        <LightModeIcon className="th-toggle-mode-icon active-icon" sx={{ fontSize: "1.25rem" }} />
        <DarkModeOutlinedIcon className="th-toggle-mode-icon inactive-icon" sx={{ fontSize: "1.25rem" }} />
      </IconButton>
    </Tooltip>
  );
};

export default DarkMode;
