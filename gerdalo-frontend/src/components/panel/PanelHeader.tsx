"use client";

import React, { useEffect } from "react";
import AppBar from "@mui/material/AppBar";
import Divider from "@mui/material/Divider";
import Toolbar from "@mui/material/Toolbar";
import IconButton from "@mui/material/IconButton";
import Box from "@mui/material/Box";
import { Link } from "@/i18n/routing";
import Tooltip from "@mui/material/Tooltip";
import { useTranslations } from "next-intl";
import MenuIcon from "@mui/icons-material/Menu";
import SiteLogo from "@/components/website/SiteLogo";
import DarkMode from "@/components/common/DarkMode";

export default function PanelHeader({
  baseHref, toggleActive, account, sidebarId, expanded, toggleRef, search, studio,
}: {
  baseHref: string;
  toggleActive: () => void;
  account: React.ReactNode;
  search?: React.ReactNode;
  studio?: boolean;
  sidebarId: string;
  expanded: boolean;
  toggleRef: React.Ref<HTMLButtonElement>;
}) {
  const t = useTranslations("common.navbar");

  useEffect(() => {
    if (studio) return;
    const elementId = document.getElementById("navbar-website-dashboard");
    const handler = () => {
      if (window.scrollY > 100) {
        elementId?.classList.add("sticky");
      } else {
        elementId?.classList.remove("sticky");
      }
    };
    window.addEventListener("scroll", handler);
    return () => window.removeEventListener("scroll", handler);
  }, [studio]);

  if (studio) return <Box component="header" className="studio-header">
    <IconButton ref={toggleRef} aria-label={t("tooltips.hideShow")} aria-controls={sidebarId}
      aria-expanded={expanded} onClick={toggleActive}><MenuIcon /></IconButton>
    <DarkMode />
    <Divider orientation="vertical" flexItem />
    {account}
  </Box>;

  return (
    <div className="top-navbar-dark">
      <AppBar
        id="navbar-website-dashboard"
        color="inherit"
        sx={{
          backgroundColor: "background.paper",
          boxShadow: "initial",
          borderRadius: "0 0 15px 15px",
          py: { xs: "4px", sm: "3px" },
          px: "0 !important",
          width: "initial",
          zIndex: "489",
        }}
        className="top-navbar"
      >
        <Box className="top-navbar-content">
          <Toolbar
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              flexWrap: "nowrap",
              minHeight: { xs: 56, sm: 64 },
              gap: 1,
            }}
          >
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-start",
                gap: { xs: "8px", sm: "5px", md: "15px" },
                minWidth: 0,
              }}
            >
              <Box className="logos">
                <Link href={baseHref} prefetch={false} className="logo">
                  <SiteLogo imageHeight={36} />
                </Link>
              </Box>

              <Tooltip title={t("tooltips.hideShow")} arrow>
                <IconButton
                  size="small"
                  edge="start"
                  color="inherit"
                  ref={toggleRef}
                  aria-label={t("tooltips.hideShow")}
                  aria-controls={sidebarId}
                  aria-expanded={expanded}
                  onClick={toggleActive}
                  className="top-burger"
                >
                  <MenuIcon sx={{ fontSize: "1.5rem" }} />
                </IconButton>
              </Tooltip>
            </Box>

            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                justifyContent: "flex-end",
                gap: { xs: "4px", sm: "8px", lg: "15px" },
                flexShrink: 0,
              }}
            >
              {search}
              <DarkMode />
              {account}
            </Box>
          </Toolbar>
        </Box>
      </AppBar>
    </div>
  );
}
