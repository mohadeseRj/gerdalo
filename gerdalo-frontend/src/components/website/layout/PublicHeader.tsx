"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/routing";
import Button from "@mui/material/Button";
import Badge from "@mui/material/Badge";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import FavoriteBorderIcon from "@mui/icons-material/FavoriteBorder";
import MenuIcon from "@mui/icons-material/Menu";
import NotificationsNoneIcon from "@mui/icons-material/NotificationsNone";
import PersonOutlineIcon from "@mui/icons-material/PersonOutline";
import SearchIcon from "@mui/icons-material/Search";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import { useLocale, useTranslations } from "next-intl";
import { productService, type Category } from "@/services/productService";
import { categoryProductsPath } from "@/lib/products-hub";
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
import HeaderMegaMenuPanel from "./HeaderMegaMenuPanel";
import HeaderSearch from "./HeaderSearch";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import GridViewOutlinedIcon from "@mui/icons-material/GridViewOutlined";
import BrushOutlinedIcon from "@mui/icons-material/BrushOutlined";
import AccountNavigation from "../account/AccountNavigation";
import { getAccountMenuForAuthState, getAccountMenuTranslationKey, HEADER_MAIN_NAV, productsMenu, resolveHeaderAuthState } from "./headerData";

const MEGA_CLOSE_DELAY_MS = 180;

export default function PublicHeader({ activeLocales }: { activeLocales: string[] }) {
  const t = useTranslations("common.website.header");
  const locale = useLocale();
  const [categories, setCategories] = useState<Category[]>([]);
  const notificationText = useTranslations("common.marketplaceNotifications");
  const { unreadCount } = useMarketplaceNotifications();
  const pathname = usePathname();
  const accountText = useTranslations("common.marketplaceProfile");
  const theme = useTheme();
  const desktopHeader = useMediaQuery(theme.breakpoints.up("lg"));
  const isRtl = theme.direction === "rtl";
  const openLogin = useMarketplaceLogin();
  const { user, isAuthenticated, logout } = useAuth();
  const { isDarkMode } = useThemeMode();

  const [mobileOpen, setMobileOpen] = useState(false);
  const [mobileAccountOpen, setMobileAccountOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [productsMegaOpen, setProductsMegaOpen] = useState(false);
  const [mobileProductsOpen, setMobileProductsOpen] = useState(false);
  const [headerHidden, setHeaderHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const headerRef = useRef<HTMLElement | null>(null);
  const lastScrollY = useRef(0);

  const authState = resolveHeaderAuthState(isAuthenticated, user?.type);
  const isMarketplaceUser = authState === "buyer";
  const accountMenu =
    authState === "guest"
      ? []
      : getAccountMenuForAuthState(authState).map((item) => ({
          ...item,
          label: t(`${getAccountMenuTranslationKey(authState)}.${item.labelKey}`),
        }));
  useEffect(() => {
    if (!productsMegaOpen && !mobileProductsOpen) return;
    const controller = new AbortController();
    productService.categories(controller.signal, locale).then(setCategories).catch(() => {});
    return () => controller.abort();
  }, [productsMegaOpen, mobileProductsOpen, locale]);

  const localizedProducts = {
    categories: [...(categories.length ? [{
      id: 'catalog', title: accountText('categories'),
      items: categories.map(category => ({ id: 'catalog-' + category.id, label: category.name, href: categoryProductsPath(category.id) })),
    }] : []), ...productsMenu.categories.map((category) => ({
      id: category.id,
      title: t(`productsMenu.${category.titleKey}`),
      items: category.items.map((item) => ({
        id: item.id,
        href: item.href,
        label: t(`productsMenu.${item.labelKey}`),
      })),
    }))],
    viewAll: {
      id: productsMenu.viewAll.id,
      href: productsMenu.viewAll.href,
      label: t(`productsMenu.${productsMenu.viewAll.labelKey}`),
    },
  };

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (!headerRef.current?.contains(event.target as Node)) {
        setProductsMegaOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  useEffect(() => {
    lastScrollY.current = window.scrollY;
    setScrolled(window.scrollY > 12);

    const onScroll = () => {
      const y = window.scrollY;
      const delta = y - lastScrollY.current;
      setScrolled(y > 12);

      if (mobileOpen || mobileSearchOpen || productsMegaOpen) {
        setHeaderHidden(false);
        lastScrollY.current = y;
        return;
      }

      if (y < 8) {
        setHeaderHidden(false);
      } else if (delta > 8) {
        setHeaderHidden(true);
        setProductsMegaOpen(false);
      } else if (delta < -8) {
        setHeaderHidden(false);
      }

      lastScrollY.current = y;
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [mobileOpen, mobileSearchOpen, productsMegaOpen]);

  useEffect(() => {
    setProductsMegaOpen(false);
    setMobileOpen(false);
    setMobileAccountOpen(false);
    setMobileSearchOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (desktopHeader) setMobileSearchOpen(false);
    if (desktopHeader || !isMarketplaceUser) setMobileAccountOpen(false);
  }, [desktopHeader, isMarketplaceUser]);

  const clearCloseTimer = () => {
    if (closeTimer.current) {
      clearTimeout(closeTimer.current);
      closeTimer.current = null;
    }
  };

  const openProductsMega = () => {
    clearCloseTimer();
    setProductsMegaOpen(true);
  };

  const scheduleCloseProductsMega = () => {
    clearCloseTimer();
    closeTimer.current = setTimeout(() => setProductsMegaOpen(false), MEGA_CLOSE_DELAY_MS);
  };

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
    if (item.id !== "products") {
      return (
        <Box key={item.id} component={Link} prefetch={false} href={item.href} sx={navItemSx(isActive(item.href))}>
          {t(`nav.${item.labelKey}`)}
        </Box>
      );
    }

    const active = isActive(item.href) || productsMegaOpen;

    return (
      <Box key={item.id} onMouseEnter={openProductsMega} onMouseLeave={scheduleCloseProductsMega} sx={{ position: "relative" }}>
        <Box
          component="button"
          type="button"
          aria-expanded={productsMegaOpen}
          aria-haspopup="true"
          onClick={() => setProductsMegaOpen((current) => !current)}
          sx={navItemSx(active)}>
          {t(`nav.${item.labelKey}`)}
          <ExpandMoreIcon
            sx={{
              fontSize: 16,
              transition: "transform 0.18s ease",
              transform: productsMegaOpen ? "rotate(180deg)" : "none",
            }}
          />
        </Box>
        <HeaderMegaMenuPanel
          open={productsMegaOpen}
          onMouseEnter={openProductsMega}
          onMouseLeave={scheduleCloseProductsMega}
          categories={localizedProducts.categories}
          viewAll={localizedProducts.viewAll}
          onNavigate={() => setProductsMegaOpen(false)}
        />
      </Box>
    );
  };

  return (
    <>
      <Box
        ref={headerRef}
        component="header"
        sx={{
          position: "fixed",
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
            <IconButton
              onClick={() => setMobileOpen(true)}
              aria-label={t("openMenu")}
              sx={{ ...iconBtnSx, display: { xs: "inline-flex", lg: "none" } }}>
              <MenuIcon />
            </IconButton>

            <Stack direction="row" alignItems="center" spacing={{ lg: 4, xl: 5 }} sx={{ flexShrink: 0, display: { xs: "contents", lg: "flex" } }}>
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

            <Box sx={{ display: { xs: "none", lg: "flex" }, flex: 1, justifyContent: "center", px: 1, minWidth: 0 }}>
              <HeaderSearch placeholder={t("searchPlaceholder")} ariaLabel={t("search")} />
            </Box>

            <Stack direction="row" alignItems="center" spacing={0.5} sx={{ flexShrink: 0 }}>
              <IconButton
                onClick={() => setMobileSearchOpen(true)}
                aria-label={t("search")}
                sx={{ ...iconBtnSx, display: { xs: "inline-flex", lg: "none" } }}>
                <SearchIcon />
              </IconButton>

              <Box sx={{ display: { xs: "none", lg: "flex" }, alignItems: "center", gap: 0.5 }}>
                <LanguageSwitcher activeLocales={activeLocales} />
                <DarkMode variant="public" />
              </Box>

              {authState === "guest" && <Button sx={{ display: { lg: "none" } }} onClick={openLogin}>{accountText("login")}</Button>}
              {isMarketplaceUser && (
                <>
                  <IconButton
                    component={Link} prefetch={false}
                    href={PageUrls.Website.Wishlist}
                    aria-label={t("wishlist")}
                    sx={{ ...iconBtnSx, display: { xs: "none", lg: "inline-flex" } }}>
                    <FavoriteBorderIcon />
                  </IconButton>

                  <IconButton component={Link} prefetch={false} href={PageUrls.Website.Cart} aria-label={t("cart")}
                    sx={{ ...iconBtnSx, display: { xs: "none", lg: "inline-flex" } }}>
                    <ShoppingBagOutlinedIcon />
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
                <HeaderAccount
                  authState={authState}
                  buyerLabel={t("myAccount")}
                  adminLabel={t("adminPanel")}
                  guestLabel={accountText("login")}
                  menuItems={accountMenu}
                  onLogout={handleLogout}
                />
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
                <Box key={item.id}>
                  <Box
                    component="button"
                    type="button"
                    onClick={() => setMobileProductsOpen((current) => !current)}
                    sx={{
                      width: "100%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      color: mobileProductsOpen ? INK : MUTED,
                      bgcolor: mobileProductsOpen ? "color-mix(in srgb, var(--yellow-500) 12%, transparent)" : "transparent",
                      borderRadius: radii.md,
                      px: 2,
                      py: 1.5,
                      fontWeight: 700,
                      fontSize: 14,
                      border: "none",
                      cursor: "pointer",
                      fontFamily: "inherit",
                    }}>
                    {t(`nav.${item.labelKey}`)}
                    <ExpandMoreIcon
                      sx={{
                        fontSize: 18,
                        transform: mobileProductsOpen ? "rotate(180deg)" : "none",
                        transition: "transform 0.2s",
                      }}
                    />
                  </Box>
                  <Collapse in={mobileProductsOpen}>
                    <Stack spacing={0.25} sx={{ pt: 0.5, pb: 1, ps: 1 }}>
                      {localizedProducts.categories.flatMap((category) => [
                        <Typography
                          key={`cat-${category.id}`}
                          sx={{
                            px: 2,
                            pt: 1.25,
                            pb: 0.5,
                            color: INK,
                            fontSize: 12,
                            fontWeight: 800,
                          }}>
                          {category.title}
                        </Typography>,
                        ...category.items.map((link) => (
                          <Box
                            key={link.id}
                            component={Link} prefetch={false}
                            href={link.href}
                            onClick={() => setMobileOpen(false)}
                            sx={{
                              color: MUTED,
                              borderRadius: radii.md,
                              px: 2,
                              py: 1.05,
                              fontWeight: 600,
                              fontSize: 13.5,
                              textDecoration: "none",
                              "&:hover": { color: INK, bgcolor: "var(--paper-100)" },
                            }}>
                            {link.label}
                          </Box>
                        )),
                      ])}
                      <Box
                        component={Link} prefetch={false}
                        href={localizedProducts.viewAll.href}
                        onClick={() => setMobileOpen(false)}
                        sx={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 0.75,
                          color: INK,
                          borderRadius: radii.md,
                          px: 2,
                          py: 1.15,
                          fontWeight: 700,
                          fontSize: 13.5,
                          textDecoration: "none",
                        }}>
                        {localizedProducts.viewAll.label}
                        <ArrowBackIosNewIcon sx={{ fontSize: 11, color: YELLOW }} />
                      </Box>
                    </Stack>
                  </Collapse>
                </Box>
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
          "& a, & button": { flex: 1, minWidth: 0, px: 0, minHeight: 60, fontSize: 11, flexDirection: "column", gap: 0.5 },
        }}>
          <Button component={Link} href="/"><HomeOutlinedIcon />{accountText("home")}</Button>
          <Button onClick={() => setMobileOpen(true)}><GridViewOutlinedIcon />{accountText("categories")}</Button>
          <Button component={Link} href="/#studio"><BrushOutlinedIcon />{accountText("design")}</Button>
          <Button component={Link} href={PageUrls.Website.Cart}><ShoppingBagOutlinedIcon />{t("cart")}</Button>
          <Button onClick={authState === "guest" ? openLogin : authState === "admin" ? () => setMobileOpen(true) : openMobileAccount}>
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
