"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert, Button } from "@mui/material";
import { Link } from "@/i18n/routing";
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
  const studio = useTranslations("studio");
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
    <div lang={locale} dir={locale === 'fa' ? 'rtl' : 'ltr'}>
      <DirectionProvider direction={locale === 'fa' ? 'rtl' : 'ltr'}>
        <SiteSettingsProvider settings={settings}>
          <PanelMuiTheme>
            <PanelShell closeOnNavigate navigation={{
              baseHref: STUDIO_BASE,
              label: t("panel"),
              groups: [{
                label: t("panel"),
                links: [
                  { href: STUDIO_BASE, label: studio("dashboard"), icon: "dashboard", exact: true },
                  ...["designs", "collections", "jobs", "sales", "earnings", "learn"].map(key => ({
                    href: STUDIO_BASE + key + "/", label: studio(key), icon: key === "designs" ? "category" : "article",
                  })),
                  { href: STUDIO_BASE + "products/", label: t("designerProducts"), icon: "inventory_2" },
                  { href: STUDIO_BASE + "taxonomies/", label: taxonomy("heading"), icon: "local_offer" },
                  { href: STUDIO_BASE + "settings/", label: studio("profile"), icon: "seo_settings" },
                  { href: "/account/", label: studio("account"), icon: "dashboard" },
                  { href: STUDIO_BASE + "terms/", label: t("terms"), icon: "article" },
                ],
              }],
            }} account={<PanelAccountMenu logout={{ run: logout, busy: logoutBusy }} logoutLabel={t("logout")} />}>
              {welcome && <Alert severity="success" onClose={() => setWelcome(false)}>{seller("welcome")}</Alert>}
              {children}
              <Button component={Link} href="/studio/designs/new/" variant="contained"
                sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 20, bottom: 12, zIndex: 10 }}>
                {studio('new')}
              </Button>
            </PanelShell>
          </PanelMuiTheme>
        </SiteSettingsProvider>
      </DirectionProvider>
    </div>
  );
}
