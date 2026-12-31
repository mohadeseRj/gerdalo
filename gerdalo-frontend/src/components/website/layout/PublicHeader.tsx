"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/routing";
import Button from "@mui/material/Button";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import { allProductsPath, categoriesPath, designsPath } from "@/lib/products-hub";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import CloseIcon from "@mui/icons-material/Close";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import SearchIcon from "@mui/icons-material/Search";
import { useTranslations } from "next-intl";
import { useTheme } from "@mui/material/styles";
import { PageUrls } from "@/lib/pages";
import MobileAccountDialog from "@/components/website/account/MobileAccountDialog";
import SiteLogo from "@/components/website/SiteLogo";
import DarkMode from "@/components/common/DarkMode";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import { BORDER, contentContainerSx, INK, MUTED, ON_ACCENT, radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceLogin } from "@/components/website/auth/useMarketplaceLogin";
import { useMarketplaceNotifications } from "@/contexts/MarketplaceNotificationsContext";
import { useThemeMode } from "@/contexts/ThemeContext";
import HeaderAccount from "./HeaderAccount";
import HeaderCart, { CartIcon } from "@/components/website/cart/HeaderCart";
import HeaderSearch from "./HeaderSearch";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import GridViewOutlinedIcon from "@mui/icons-material/GridViewOutlined";
import BrushOutlinedIcon from "@mui/icons-material/BrushOutlined";
import AccountNavigation from "../account/AccountNavigation";
import { getAccountMenuForAuthState, getAccountMenuTranslationKey, HEADER_MAIN_NAV, resolveHeaderAuthState } from "./headerData";


export default function PublicHeader({ activeLocales }: { activeLocales: string[] }) {
  const t = useTranslations("common.website.header");
  const products = useTranslations("common.products");
  const productLinks = [
    { href: allProductsPath, label: products("ready") },
    { href: categoriesPath, label: products("raw") },
    { href: designsPath, label: products("design") },
  ];
  const notificationText = useTranslations("common.marketplaceNotifications");
  const { unreadCount } = useMarketplaceNotifications();
  const pathname = usePathname();
  const accountText = useTranslations("common.marketplaceProfile");
  const theme = useTheme();
  const desktopHeader = useMediaQuery(theme.breakpoints.up("lg"));
  const isRtl = theme.direction === "rtl";
  const openLogin = useMarketplaceLogin();
  const { user, isAuthenticated, logout, loading } = useAuth();
  const { isDarkMode } = useThemeMode();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);
  const searchInput = useRef<HTMLInputElement>(null);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const lastScrollY = useRef(0);

  const authState = resolveHeaderAuthState(isAuthenticated, user?.type);
  useEffect(() => {
    if (!desktopHeader) return;
    function focusSearch(event: KeyboardEvent) {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented ||
        event.isComposing || !(event.target instanceof Element) ||
        event.target.closest('input,textarea,select,[contenteditable],[role="textbox"]')) return;
      event.preventDefault();
      setHeaderHidden(false);
      searchInput.current?.focus();
    }
    document.addEventListener('keydown', focusSearch);
    return () => document.removeEventListener('keydown', focusSearch);
  }, [desktopHeader]);

  const isMarketplaceUser = authState === "buyer";
  const accountMenu =
    authState === "guest"
      ? []
      : getAccountMenuForAuthState(authState).map((item) => ({
          ...item,
          label: t(`${getAccountMenuTranslationKey(authState)}.${item.labelKey}`),
        }));
  useEffect(() => {
    lastScrollY.current = window.scrollY;
    setScrolled(window.scrollY > 12);

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      setScrolled(y > 12);

      if (mobileOpen || mobileSearchOpen) {
        setHeaderHidden(false);
        lastScrollY.current = y;
        return;
      }

      if (y < 8) {
        setHeaderHidden(false);
      } else if (delta > 8) {
        setHeaderHidden(true);
      } else if (delta < -8) {
        setHeaderHidden(false);
      }

      lastScrollY.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mobileOpen, mobileSearchOpen]);

  // Bars that stick under the header move up while it is out of sight.
  useEffect(() => {
    document.documentElement.toggleAttribute("data-header-hidden", headerHidden);
    return () => document.documentElement.removeAttribute("data-header-hidden");
  }, [headerHidden]);

  useEffect(() => {
    setMobileOpen(false);
    setMobileAccountOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (desktopHeader) setMobileSearchOpen(false);
    if (desktopHeader || !isMarketplaceUser) setMobileAccountOpen(false);
  }, [desktopHeader, isMarketplaceUser]);

  const isActive = (href: string) => {
    const clean = pathname?.replace(/^\/[a-z]{2}(?=\/)/, "") ?? "/";
    return href === "/" ? clean === "/" : clean.startsWith(href.replace(/\/$/, ""));
  };

  const navItemSx = (active: boolean) => ({
    color: active ? INK : MUTED,
    fontSize: 14,
    fontWeight: 700,
    textDecoration: "none",
    position: "relative" as const,
    display: "inline-flex",
    alignItems: "center",
    gap: 0.35,
    py: 1.1,
    px: 0,
    background: "none",
    border: "none",
    cursor: "pointer",
    fontFamily: "inherit",
    transition: "color 0.18s ease",
    "&:hover": { color: INK },
    "&::after": {
      content: '""',
      position: "absolute",
      insetInline: 0,
      bottom: 0,
      height: 2,
      borderRadius: radii.pill,
      transform: active ? "scaleX(1)" : "scaleX(0)",
      transformOrigin: "center",
      transition: "transform 0.18s ease",
    },
    "&:hover::after": { transform: "scaleX(1)" },
  });

  const iconBtnSx = {
    color: INK,
    width: 40,
    height: 40,
    borderRadius: radii.md,
    border: `1px solid transparent`,
    transition: "background 0.18s ease, border-color 0.18s ease",
    "&:hover": {
      bgcolor: "var(--paper-100)",
      borderColor: BORDER,
    },
  };

  const handleLogout = () => {
    void logout();
  };

  const openMobileAccount = () => {
    setMobileOpen(false);
    setMobileAccountOpen(true);
  };

  const renderDesktopNavItem = (item: (typeof HEADER_MAIN_NAV)[number]) => {
    return (
      <Box key={item.id} component={Link} prefetch={false} href={item.href} sx={navItemSx(isActive(item.href))}>
        {t(`nav.${item.labelKey}`)}
      </Box>
    );
  };

  return (
    <>
      <Box
        component="header"
        sx={{
          position: "fixed",
          "@media (scripting: none)": { "& .script-search": { display: "none" } },
          top: headerHidden ? -120 : 0,
          left: 0,
          right: 0,
          zIndex: 1100,
          width: "calc(100% - 16px)",
          maxWidth: "1920px",
          mx: "auto",
          ...(isDarkMode
            ? {
                border: scrolled
                  ? "1px solid color-mix(in srgb, var(--paper-0) 14%, var(--line))"
                  : "1px solid color-mix(in srgb, var(--paper-0) 10%, var(--line))",
                bgcolor: scrolled ? "color-mix(in srgb, #17150F 90%, transparent)" : "color-mix(in srgb, #17150F 82%, transparent)",
                boxShadow: scrolled
                  ? "0 12px 36px rgba(0, 0, 0, 0.55), inset 0 1px 0 color-mix(in srgb, var(--paper-0) 8%, transparent)"
                  : "0 8px 24px rgba(0, 0, 0, 0.4), inset 0 1px 0 color-mix(in srgb, var(--paper-0) 6%, transparent)",
              }
            : {
                border: scrolled
                  ? "1px solid color-mix(in srgb, var(--ink-900) 12%, var(--line))"
                  : "1px solid color-mix(in srgb, var(--ink-900) 8%, var(--line))",
                bgcolor: scrolled
                  ? "color-mix(in srgb, var(--paper-0) 88%, transparent)"
                  : "color-mix(in srgb, var(--paper-0) 72%, transparent)",
                boxShadow: scrolled
                  ? "0 12px 36px color-mix(in srgb, var(--ink-900) 14%, transparent), 0 1px 0 color-mix(in srgb, var(--paper-0) 80%, transparent) inset"
                  : "0 8px 28px color-mix(in srgb, var(--ink-900) 10%, transparent), 0 1px 0 color-mix(in srgb, var(--paper-0) 65%, transparent) inset",
              }),
          backdropFilter: scrolled ? "blur(22px) saturate(1.15)" : "blur(18px) saturate(1.1)",
          WebkitBackdropFilter: scrolled ? "blur(22px) saturate(1.15)" : "blur(18px) saturate(1.1)",
          borderRadius: "0 0 24px 24px",
          transition: "top 0.22s ease, background-color 0.22s ease, border-color 0.22s ease, box-shadow 0.22s ease, backdrop-filter 0.22s ease",
          pointerEvents: headerHidden ? "none" : "auto",
        }}>
        <Container maxWidth={false} sx={contentContainerSx}>
          {mobileSearchOpen && (
            <Stack
              direction="row"
              alignItems="center"
              dir={isRtl ? "rtl" : "ltr"}
              sx={{
                minHeight: { xs: 56, md: 64 },
                width: "100%",
                display: { xs: "flex", lg: "none" },
              }}>
              <HeaderSearch
                compact
                autoFocus
                placeholder={t("searchPlaceholder")}
                ariaLabel={t("search")}
                onSubmitSearch={() => setMobileSearchOpen(false)}
                onCancel={() => setMobileSearchOpen(false)}
              />
            </Stack>
          )}

          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            dir={isRtl ? "rtl" : "ltr"}
            sx={{
              minHeight: { xs: 56, md: 64 },
              gap: { xs: 1, md: 2 },
              display: mobileSearchOpen ? { xs: "none", lg: "flex" } : "flex",
            }}>
            <Stack direction="row" alignItems="center" spacing={{ lg: 4, xl: 5 }} sx={{ flexShrink: 0, order: { xs: isRtl ? 0 : 1, lg: 0 } }}>
              <Link prefetch={false} href={PageUrls.Website.Home} aria-label={t("homeAriaLabel")}>
                <SiteLogo imageHeight={36} />
              </Link>

              <Stack
                component="nav"
                direction="row"
                spacing={{ md: 2.5, lg: 3.5 }}
                alignItems="center"
                dir={isRtl ? "rtl" : "ltr"}
                sx={{ display: { xs: "none", lg: "flex" }, flexShrink: 0 }}>
                {HEADER_MAIN_NAV.map(renderDesktopNavItem)}
              </Stack>
            </Stack>

            <Box sx={{ display: { xs: "none", lg: "flex" }, flex: 1, justifyContent: "center", px: 1, minWidth: 0,
              "@media (scripting: none)": { display: "flex" } }}>
              <HeaderSearch inputRef={searchInput} placeholder={t("searchPlaceholder")} ariaLabel={t("search")} />
            </Box>

            <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
              <IconButton
                className="script-search"
                onClick={() => {
                  window.history.pushState({ mobileSearch: true }, "");
                  setMobileSearchOpen(true);
                }}
                aria-label={t("search")}
                sx={{ ...iconBtnSx, display: { xs: "inline-flex", lg: "none" } }}>
                <SearchIcon />
              </IconButton>

              <Box sx={{ display: { xs: "none", lg: "flex" }, alignItems: "center", gap: 0.5 }}>
                <noscript>{activeLocales.map(code => <Link key={code} href={pathname} locale={code}>{code.toUpperCase()}</Link>)}</noscript>
                <LanguageSwitcher activeLocales={activeLocales} />
                <DarkMode variant="public" />
              </Box>

              {authState !== "admin" && <HeaderCart sx={iconBtnSx} />}

              {!loading && authState === "guest" && <Button sx={{ display: { lg: "none" } }} onClick={openLogin}>{accountText("login")}</Button>}
              {isMarketplaceUser && (
                <>
                  <IconButton
                    component={Link} prefetch={false}
                    href={PageUrls.Website.Wishlist}
                    aria-label={t("wishlist")}
                    sx={{ ...iconBtnSx, display: { xs: "none", lg: "inline-flex" } }}>
                    <FavoriteBorderIcon />
                  </IconButton>

                  {unreadCount > 0 && (
                    <IconButton component={Link} prefetch={false} href={PageUrls.Website.AccountNotifications}
                      aria-label={notificationText("unreadCount", { count: unreadCount })} sx={iconBtnSx}>
                      <Badge variant="dot" color="error"><NotificationsNoneIcon /></Badge>
                    </IconButton>
                  )}
                  <IconButton onClick={openMobileAccount} aria-label={t("myAccount")} aria-haspopup="dialog"
                    sx={{ ...iconBtnSx, display: { xs: "inline-flex", lg: "none" } }}>
                    <PersonOutlineIcon />
                  </IconButton>
                </>
              )}

              <Box sx={{ display: { xs: "none", lg: "block" }, ms: 0.5 }}>
                <noscript><Button component={Link} href="/login">{accountText("login")}</Button></noscript>
                {loading ? <Box sx={{ width: 96, height: 36, "@media (scripting: none)": { display: "none" } }} aria-busy="true" /> : <HeaderAccount
                  authState={authState}
                  buyerLabel={t("myAccount")}
                  adminLabel={t("adminPanel")}
                  guestLabel={accountText("login")}
                  menuItems={accountMenu}
                  onLogout={handleLogout}
                />}
              </Box>
            </Stack>
          </Stack>
        </Container>
      </Box>

      <Drawer
        anchor={isRtl ? "left" : "right"}
        open={mobileOpen}
        onClose={() => setMobileOpen(false)}
        SlideProps={{ direction: isRtl ? "right" : "left" }}
        PaperProps={{
          style: isRtl
            ? {
                left: 0,
                right: "auto",
                borderTopRightRadius: 20,
                borderBottomRightRadius: 20,
              }
            : {
                right: 0,
                left: "auto",
                borderTopLeftRadius: 20,
                borderBottomLeftRadius: 20,
              },
          sx: { width: "min(340px, 100vw)", p: 2.5, bgcolor: WHITE, color: INK },
        }}>
        <Stack direction="row" alignItems="center" justifyContent="space-between" dir={isRtl ? "rtl" : "ltr"} sx={{ mb: 3 }}>
          <SiteLogo imageHeight={36} />
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <LanguageSwitcher activeLocales={activeLocales} />
            <DarkMode variant="public" />
            <IconButton onClick={() => setMobileOpen(false)} aria-label={t("closeMenu")} sx={{ color: INK }}>
              <CloseIcon />
            </IconButton>
          </Stack>
        </Stack>

        <Stack spacing={0.5} dir={isRtl ? "rtl" : "ltr"}>
          {HEADER_MAIN_NAV.map((item) => {
            if (item.id === "products") {
              return (
                <Stack key={item.id}>
                  <Button component={Link} href={item.href} prefetch={false} onClick={() => setMobileOpen(false)}
                    sx={{ justifyContent: "flex-start", color: INK, fontWeight: 700 }}>
                    {t("nav.products")}
                  </Button>
                  {productLinks.map(link => (
                    <Button key={link.href} component={Link} href={link.href} prefetch={false}
                      onClick={() => setMobileOpen(false)} sx={{ justifyContent: "flex-start", ps: 3, color: MUTED }}>
                      {link.label}
                    </Button>
                  ))}
                </Stack>
              );
            }
            return (
              <Box
                key={item.id}
                component={Link} prefetch={false}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                sx={{
                  color: isActive(item.href) ? INK : MUTED,
                  bgcolor: isActive(item.href) ? "color-mix(in srgb, var(--yellow-500) 12%, transparent)" : "transparent",
                  borderRadius: radii.md,
                  px: 2,
                  py: 1.5,
                  fontWeight: 700,
                  fontSize: 14,
                  textDecoration: "none",
                }}>
                {t(`nav.${item.labelKey}`)}
              </Box>
            );
          })}

          {isMarketplaceUser && (
            <>
              <Box sx={{ borderTop: `1px solid ${BORDER}`, my: 1.5 }} />
              <Box
                component={Link} prefetch={false}
                href={PageUrls.Website.Wishlist}
                onClick={() => setMobileOpen(false)}
                sx={{
                  color: MUTED,
                  borderRadius: radii.md,
                  px: 2,
                  py: 1.5,
                  fontWeight: 700,
                  fontSize: 14,
                  textDecoration: "none",
                }}>
                {t("wishlist")}
              </Box>

            </>
          )}

          {authState === "guest" ? (
            <Box
              component="button"
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openLogin();
              }}
              sx={{
                mt: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 1,
                bgcolor: YELLOW,
                color: ON_ACCENT,
                border: "1px solid var(--yellow-600)",
                borderRadius: radii.md,
                px: 2,
                py: 1.4,
                fontWeight: 800,
                fontSize: 14,
                textDecoration: "none",
                cursor: "pointer",
                fontFamily: "inherit",
                width: "100%",
              }}>
              {accountText("login")}
            </Box>
          ) : (
            <>
              <Box sx={{ borderTop: `1px solid ${BORDER}`, my: 1.5 }} />
              <Typography sx={{ px: 2, pt: 1, pb: 0.5, color: MUTED, fontSize: 12, fontWeight: 700 }}>
                {authState === "admin" ? t("adminPanel") : t("myAccount")}
              </Typography>
              {isMarketplaceUser ? <AccountNavigation onSelect={() => setMobileOpen(false)} /> : accountMenu.map((item) =>
                item.danger ? (
                  <Box
                    key={item.id}
                    component="button"
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      handleLogout();
                    }}
                    sx={{
                      textAlign: "start",
                      border: "none",
                      background: "none",
                      color: "var(--danger)",
                      borderRadius: radii.md,
                      px: 2,
                      py: 1.35,
                      fontWeight: 700,
                      fontSize: 14,
                      fontFamily: "inherit",
                      cursor: "pointer",
                    }}>
                    {item.label}
                  </Box>
                ) : item.id === "account" ? (
                  <Box key={item.id} component="button" type="button" onClick={openMobileAccount} aria-haspopup="dialog"
                    sx={{
                      textAlign: "start", border: 0, background: "none", borderRadius: radii.md,
                      color: MUTED, px: 2, py: 1.35, fontWeight: 700, fontSize: 14, fontFamily: "inherit", cursor: "pointer",
                    }}>
                    {item.label}
                  </Box>
                ) : (
                  <Box
                    key={item.id}
                    component={Link} prefetch={false}
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      color: MUTED,
                      borderRadius: radii.md,
                      px: 2,
                      py: 1.35,
                      fontWeight: 700,
                      fontSize: 14,
                      textDecoration: "none",
                    }}>
                    {item.label}
                  </Box>
                ),
              )}
            </>
          )}
        </Stack>
      </Drawer>
      {pathname.replace(/\/$/, "") !== "/login" && (
        <Stack component="nav" direction="row" sx={{
          position: "fixed", insetInline: 0, bottom: 0, zIndex: 1100, display: { lg: "none" },
          bgcolor: "var(--paper-0)", borderTop: "1px solid var(--line)", pb: "env(safe-area-inset-bottom)",
          "& noscript": {
            display: "none",
            "@media (scripting: none)": { display: "contents" },
          },
          "& a, & button": { flex: 1, minWidth: 0, px: 0, minHeight: 60, fontSize: 11, flexDirection: "column", gap: 0.5 },
        }}>
          <Button component={Link} prefetch={false} href="/"><HomeOutlinedIcon />{accountText("home")}</Button>
          <noscript>
            <Box component="details" sx={{ flex: 1, textAlign: "center", "& summary": { cursor: "pointer", listStyle: "none", fontSize: 11, py: 1 },
              "& a": { minHeight: 44, fontSize: 14 } }}>
              <summary><GridViewOutlinedIcon sx={{ display: "block", mx: "auto" }} />{accountText("categories")}</summary>
              <Stack sx={{ position: "absolute", bottom: "100%", insetInline: 0, bgcolor: WHITE, boxShadow: "var(--shadow-card)" }}>
                <Button component={Link} href={categoriesPath}>{accountText("categories")}</Button>
                {HEADER_MAIN_NAV.map(item => <Button key={item.id} component={Link} href={item.href}>{t("nav." + item.labelKey)}</Button>)}
                <Stack direction="row">{activeLocales.map(code => <Button key={code} component={Link} href={pathname} locale={code}>{code.toUpperCase()}</Button>)}</Stack>
              </Stack>
            </Box>
          </noscript>
          <Button sx={{ "@media (scripting: none)": { display: "none" } }} onClick={() => setMobileOpen(true)}><GridViewOutlinedIcon />{accountText("categories")}</Button>
          <Button component={Link} prefetch={false} href="/editor"><BrushOutlinedIcon />{accountText("design")}</Button>
          <Button component={Link} prefetch={false} href={PageUrls.Website.Cart}><CartIcon />{t("cart")}</Button>
          <noscript><Button component={Link} href="/login"><PersonOutlineIcon />{t("myAccount")}</Button></noscript>
          <Button sx={{ "@media (scripting: none)": { display: "none" } }} disabled={loading} onClick={authState === "guest" ? openLogin : authState === "admin" ? () => setMobileOpen(true) : openMobileAccount}>
            <PersonOutlineIcon />{t("myAccount")}
          </Button>
        </Stack>
      )}
      {isMarketplaceUser && (
        <MobileAccountDialog open={mobileAccountOpen && !desktopHeader} onClose={() => setMobileAccountOpen(false)} />
      )}
    </>
  );
}
