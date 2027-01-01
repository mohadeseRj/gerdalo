"use client";

import { useState, useEffect, useCallback, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Alert } from "@mui/material";
import { apiClient } from "@/lib/api-client";
import PanelSearch from "./PanelSearch";
import { hasPermission } from "@/lib/permissions";
import { useLocale, useTranslations } from "next-intl";
import { useAuth } from "@/contexts/AuthContext";
import PanelAccountMenu from "@/components/panel/PanelAccountMenu";
import PanelShell from "@/components/panel/PanelShell";
import { websiteMenuBadgesService, type MenuBadgesData } from "@/services/websiteMenuBadgesService";
import { adminPanelNavigation } from "./adminPanelNavigation";

const MENU_BADGES_REFETCH_MS = 60_000;

export default function WebsiteDashboardLayout({ children }: { children: ReactNode }) {
  const panelText = useTranslations("panel.websiteDashboardLayout");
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

  const pathname = usePathname();
  const search = useSearchParams().get("q");
  useEffect(() => {
    let last = Date.now();
    const activity = () => {
      if (Date.now() - last < 60000) return;
      last = Date.now();
      void apiClient("/fa/v1/auth/panel/activity", { method: "POST", requiresAuth: true }).catch(() => {});
    };
    window.addEventListener("pointerdown", activity);
    window.addEventListener("keydown", activity);
    return () => {
      window.removeEventListener("pointerdown", activity);
      window.removeEventListener("keydown", activity);
    };
  }, []);
  const navigation = adminPanelNavigation(t, user?.permissions, menuBadges);
  const links = navigation.groups.flatMap(group => [...group.links, ...(group.accordion?.links ?? [])]);
  const path = pathname.replace(/\/$/, "");
  const matched = links.find(link => path === link.href.replace(/\/$/, "") || (!link.exact && path.startsWith(link.href)));
  const superAdmin = user?.roles?.some(role => role.name === "super-admin");
  const restricted = /\/(?:admins|roles)\/add$|\/roles\/\d+$/.test(path) && !superAdmin;
  const permitted = matched && !restricted
    && (!path.endsWith("/admins/add") || hasPermission(user?.permissions, "access.admins.create"))
    && (!path.endsWith("/roles/add") || hasPermission(user?.permissions, "access.roles.create"))
    && (!/\/roles\/\d+$/.test(path) || hasPermission(user?.permissions, "access.roles.update"));
  return (
    <PanelShell navigation={navigation} closeOnNavigate search={<PanelSearch permissions={user?.permissions} />}
      account={<PanelAccountMenu logout={{ href: "/authentication/logout/" }} />}>
      {permitted ? <div key={search}>{children}</div> : <Alert severity="error">{panelText("alert")}</Alert>}
    </PanelShell>
  );
}
