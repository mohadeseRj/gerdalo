"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import PanelAccountMenu from "@/components/panel/PanelAccountMenu";
import PanelShell from "@/components/panel/PanelShell";
import { websiteMenuBadgesService, type MenuBadgesData } from "@/services/websiteMenuBadgesService";
import { adminPanelNavigation } from "./adminPanelNavigation";

const MENU_BADGES_REFETCH_MS = 60_000;

export default function WebsiteDashboardLayout({ children }: { children: ReactNode }) {
  const [menuBadges, setMenuBadges] = useState<MenuBadgesData | null>(null);
  const locale = useLocale();
  const t = useTranslations("common.dashboard");
  const { user } = useAuth();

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

  return (
    <PanelShell navigation={adminPanelNavigation(t, user?.permissions, menuBadges)}
      account={<PanelAccountMenu logout={{ href: "/authentication/logout/" }} />}>
      {children}
    </PanelShell>
  );
}
