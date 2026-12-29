"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Alert, Button } from "@mui/material";
import { Link, usePathname, useRouter } from "@/i18n/routing";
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

export default function StudioShell({ children, settings, earningsOnly = false }: {
  children: ReactNode; settings: SEOSettings | null; earningsOnly?: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const onEarnings = pathname.startsWith(STUDIO_BASE + "earnings");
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

  useEffect(() => {
    if (earningsOnly && !onEarnings) router.replace(STUDIO_BASE + "earnings/");
  }, [earningsOnly, onEarnings, router]);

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
                links: earningsOnly ? [
                  { href: STUDIO_BASE + "earnings/", label: studio("earnings"), icon: "article" },
                  { href: "/account/", label: studio("account"), icon: "dashboard" },
                ] : [
                  { href: STUDIO_BASE, label: studio("dashboard"), icon: "dashboard", exact: true },
                  ...["designs", "collections", "jobs", "sales", "earnings", "learn"].map(key => ({
                    href: STUDIO_BASE + key + "/", label: studio(key), icon: key === "designs" ? "category" : "article",
                  })),
                  { href: STUDIO_BASE + "products/", label: t("designerProducts"), icon: "inventory_2" },
                  { href: STUDIO_BASE + "taxonomies/", label: taxonomy("tagsHeading"), icon: "local_offer" },
                  { href: STUDIO_BASE + "settings/", label: studio("profile"), icon: "seo_settings" },
                  { href: "/account/", label: studio("account"), icon: "dashboard" },
                  { href: STUDIO_BASE + "terms/", label: t("terms"), icon: "article" },
                ],
              }],
            }} account={<PanelAccountMenu logout={{ run: logout, busy: logoutBusy }} logoutLabel={t("logout")} />}>
              {welcome && <Alert severity="success" onClose={() => setWelcome(false)}>{seller("welcome")}</Alert>}
              {earningsOnly && !onEarnings ? null : children}
              {!earningsOnly && <Button component={Link} href="/studio/designs/new/" variant="contained"
                sx={{ display: { xs: 'flex', md: 'none' }, position: 'fixed', insetInline: 20, bottom: 12, zIndex: 10 }}>
                {studio('new')}
              </Button>}
            </PanelShell>
          </PanelMuiTheme>
        </SiteSettingsProvider>
      </DirectionProvider>
    </div>
  );
}
