"use client";

import React, { useState, useEffect, useCallback, ReactNode } from "react";
import { useLocale } from "next-intl";
import WebsiteDashboardSidebar from "./WebsiteDashboardSidebar";
import WebsiteDashboardNavbar from "./WebsiteDashboardNavbar";
import WebsiteDashboardFooter from "./WebsiteDashboardFooter";
import { websiteMenuBadgesService, type MenuBadgesData } from "@/services/websiteMenuBadgesService";

const MENU_BADGES_REFETCH_MS = 60_000;

interface WebsiteDashboardLayoutProps {
  children: ReactNode;
}

/**
 * Website Dashboard layout — duplicates Main Dashboard UI (sidebar, navbar, main, footer) with empty content.
 */
export default function WebsiteDashboardLayout({ children }: WebsiteDashboardLayoutProps) {
  const [active, setActive] = useState(false);
  const [menuBadges, setMenuBadges] = useState<MenuBadgesData | null>(null);
  const locale = useLocale();
  const toggleActive = () => setActive((prev) => !prev);
  const closeSidebar = useCallback(() => setActive(false), []);

  const fetchMenuBadges = useCallback(async () => {
    try {
      const data = await websiteMenuBadgesService.getMenuBadges(locale);
      setMenuBadges(data);
    } catch {
      setMenuBadges(null);
    }
  }, [locale]);

  useEffect(() => {
    fetchMenuBadges();
    const interval = setInterval(fetchMenuBadges, MENU_BADGES_REFETCH_MS);
    return () => clearInterval(interval);
  }, [fetchMenuBadges]);

  useEffect(() => {
    if (!active) return;

    const handleOutsideInteraction = (event: MouseEvent | TouchEvent) => {
      if (window.innerWidth >= 1200) return;

      const target = event.target as Element | null;
      if (!target) return;

      // Keep sidebar open when interaction starts from sidebar or its toggles.
      if (target.closest(".left-sidebar-menu, .top-burger, .burger-menu")) return;

      closeSidebar();
    };

    document.addEventListener("mousedown", handleOutsideInteraction);
    document.addEventListener("touchstart", handleOutsideInteraction, { passive: true });

    return () => {
      document.removeEventListener("mousedown", handleOutsideInteraction);
      document.removeEventListener("touchstart", handleOutsideInteraction);
    };
  }, [active, closeSidebar]);

  return (
    <>
      <div className={`main-wrapper-content website-dashboard-shell ${active ? "active" : ""}`}>
        <WebsiteDashboardNavbar toggleActive={toggleActive} />
        <WebsiteDashboardSidebar toggleActive={toggleActive} menuBadges={menuBadges} />
        <div className="main-content">
          <div className="main-content-body" style={{ marginBottom: "2rem" }}>
            {children}
          </div>
          <WebsiteDashboardFooter />
        </div>
      </div>
      <div
        style={{
          position: "fixed",
          bottom: "15px",
          right: "15px",
          zIndex: "-5",
          opacity: 0,
          visibility: "hidden",
        }}
      />
    </>
  );
}
