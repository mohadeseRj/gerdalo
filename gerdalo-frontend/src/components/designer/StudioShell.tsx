"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert } from "@mui/material";
import apiClient from "@/lib/api-client";
import { auth, sellerEndpoint } from "@/services/sellerService";
import PanelAccountMenu from "@/components/panel/PanelAccountMenu";
import PanelMuiTheme from "@/components/panel/PanelMuiTheme";
import PanelShell from "@/components/panel/PanelShell";
import { DirectionProvider } from "@/contexts/DirectionContext";
import { SiteSettingsProvider } from "@/contexts/SiteSettingsContext";
import { STUDIO_BASE } from "@/lib/redirects";
import authService from "@/services/auth.service";
import type { SEOSettings } from "@/types/seo";

export default function StudioShell({ children, settings }: { children: ReactNode; settings: SEOSettings | null }) {
  const t = useTranslations("designer");
  const taxonomy = useTranslations("taxonomyPanel");
  const [logoutBusy, setLogoutBusy] = useState(false);
  const seller = useTranslations("common.seller");
  const locale = useLocale();
  const [welcome, setWelcome] = useState(false);

  useEffect(() => {
    void apiClient<{ show: boolean }>(sellerEndpoint(locale) + "/welcome", { ...auth, method: "POST" })
      .then(result => { if (result.show) setWelcome(true); })
      .catch(() => undefined);
  }, [locale]);

  async function logout() {
    setLogoutBusy(true);
    await authService.logout("fa");
    window.location.assign("/");
  }

  return (
    <div lang="fa" dir="rtl">
      <DirectionProvider direction="rtl">
        <SiteSettingsProvider settings={settings}>
          <PanelMuiTheme>
            <PanelShell closeOnNavigate navigation={{
              baseHref: STUDIO_BASE,
              label: t("panel"),
              groups: [{
                label: t("panel"),
                links: [
                  { href: STUDIO_BASE, label: t("dashboard"), icon: "dashboard", exact: true },
                  { href: STUDIO_BASE + "products/", label: t("designerProducts"), icon: "inventory_2" },
                  { href: STUDIO_BASE + "taxonomies/", label: taxonomy("heading"), icon: "local_offer" },
                  { href: STUDIO_BASE + "settings/", label: t("settings"), icon: "seo_settings" },
                  { href: STUDIO_BASE + "terms/", label: t("terms"), icon: "article" },
                ],
              }],
            }} account={<PanelAccountMenu logout={{ run: logout, busy: logoutBusy }} logoutLabel={t("logout")} />}>
              {welcome && <Alert severity="success" onClose={() => setWelcome(false)}>{seller("welcome")}</Alert>}
              {children}
            </PanelShell>
          </PanelMuiTheme>
        </SiteSettingsProvider>
      </DirectionProvider>
    </div>
  );
}
