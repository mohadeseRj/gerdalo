"use client";

import React, { useEffect, useRef, useState } from "react";
import { Link, usePathname } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Collapse from "@mui/material/Collapse";
import Container from "@mui/material/Container";
import Drawer from "@mui/material/Drawer";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import CloseIcon from "@mui/icons-material/Close";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import MenuIcon from "@mui/icons-material/Menu";
import { useLocale, useTranslations } from "next-intl";
import { useTheme } from "@mui/material/styles";
import { PageUrls } from "@/lib/pages";
import { blogService } from "@/services/blogService";
import type { BlogCategory } from "@/types/blog";
import SiteLogo from "@/components/website/SiteLogo";
import DarkMode from "@/components/common/DarkMode";
import LanguageSwitcher from "@/components/common/LanguageSwitcher";
import { BORDER, contentContainerSx, INK, MUTED, radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";

export default function PublicHeader() {
  const t = useTranslations("common.website.header");
  const pathname = usePathname();
  const locale = useLocale();
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const [mobileOpen, setMobileOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [mobileCategoriesOpen, setMobileCategoriesOpen] = useState(false);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const megaRef = useRef<HTMLDivElement | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await blogService.listCategories(locale, { per_page: 50, page: 1 });
        if (!cancelled) setCategories(res.data?.data ?? []);
      } catch {
        if (!cancelled) setCategories([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [locale]);

  useEffect(() => {
    const onDocClick = (event: MouseEvent) => {
      if (!megaRef.current?.contains(event.target as Node)) {
        setCategoriesOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, []);

  const openMega = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setCategoriesOpen(true);
  };

  const scheduleCloseMega = () => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setCategoriesOpen(false), 160);
  };

  const navLinks = [
    { key: "home", label: t("home"), href: PageUrls.Website.Home },
    { key: "about", label: t("about"), href: PageUrls.Website.About },
    { key: "contact", label: t("contact"), href: PageUrls.Website.Contact },
  ];

  const isActive = (href: string) => {
    const clean = pathname?.replace(/^\/[a-z]{2}(?=\/)/, "") ?? "/";
    return href === "/" ? clean === "/" : clean.startsWith(href.replace(/\/$/, ""));
  };

  const categoriesActive = pathname?.includes("/blog/category/") ?? false;

  const linkSx = (href: string) => ({
    color: isActive(href) ? INK : MUTED,
    fontSize: 14,
    fontWeight: 700,
    textDecoration: "none",
    position: "relative" as const,
    display: "inline-flex",
    alignItems: "center",
    transition: "color 0.2s",
    "&:hover": { color: INK },
    "&::after": isActive(href)
      ? {
          content: '""',
          position: "absolute",
          left: "50%",
          bottom: -10,
          width: 6,
          height: 6,
          borderRadius: "50%",
          bgcolor: YELLOW,
          transform: "translateX(-50%)",
        }
      : undefined,
  });

  const categoriesTriggerSx = {
    color: categoriesActive || categoriesOpen ? INK : MUTED,
    fontSize: 14,
    fontWeight: 700,
    textDecoration: "none",
    position: "relative" as const,
    display: "inline-flex",
    alignItems: "center",
    gap: 0.4,
    cursor: "pointer",
    background: "none",
    border: "none",
    p: 0,
    fontFamily: "inherit",
    transition: "color 0.2s",
    "&:hover": { color: INK },
    "&::after":
      categoriesActive || categoriesOpen
        ? {
            content: '""',
            position: "absolute",
            left: "50%",
            bottom: -10,
            width: 6,
            height: 6,
            borderRadius: "50%",
            bgcolor: YELLOW,
            transform: "translateX(-50%)",
          }
        : undefined,
  };

  return (
    <>
      <Box
        component="header"
        sx={{
          position: "sticky",
          top: 0,
          zIndex: 1100,
          bgcolor: WHITE,
          borderBottom: `1px solid ${BORDER}`,
        }}>
        <Container maxWidth={false} sx={contentContainerSx}>
          <Stack
            direction="row"
            alignItems="center"
            justifyContent="space-between"
            dir={isRtl ? "rtl" : "ltr"}
            sx={{ minHeight: { xs: 64, md: 76 } }}
            spacing={2}>
            <Link href={PageUrls.Website.Home} aria-label={t("homeAriaLabel")}>
              <SiteLogo imageHeight={42} />
            </Link>

            <Stack
              component="nav"
              direction="row"
              spacing={{ md: 3, lg: 4 }}
              alignItems="center"
              dir={isRtl ? "rtl" : "ltr"}
              sx={{ display: { xs: "none", md: "flex" } }}>
              <Box component={Link} href={PageUrls.Website.Home} sx={linkSx(PageUrls.Website.Home)}>
                {t("home")}
              </Box>
              <Box component={Link} href={PageUrls.Website.About} sx={linkSx(PageUrls.Website.About)}>
                {t("about")}
              </Box>

              <Box
                ref={megaRef}
                onMouseEnter={openMega}
                onMouseLeave={scheduleCloseMega}
                sx={{ position: "relative" }}>
                <Box
                  component="button"
                  type="button"
                  aria-expanded={categoriesOpen}
                  aria-haspopup="true"
                  onClick={() => setCategoriesOpen((v) => !v)}
                  sx={categoriesTriggerSx}>
                  {t("categories")}
                  <ExpandMoreIcon
                    sx={{
                      fontSize: 18,
                      transition: "transform 0.2s",
                      transform: categoriesOpen ? "rotate(180deg)" : "none",
                    }}
                  />
                </Box>

                <Box
                  sx={{
                    position: "absolute",
                    top: "calc(100% + 14px)",
                    insetInlineStart: 0,
                    width: { md: 360, lg: 440 },
                    maxWidth: "calc(100vw - 32px)",
                    bgcolor: WHITE,
                    border: `1px solid ${BORDER}`,
                    borderRadius: radii.lg,
                    boxShadow: "var(--gerdalo-shadow)",
                    p: 2,
                    opacity: categoriesOpen ? 1 : 0,
                    visibility: categoriesOpen ? "visible" : "hidden",
                    pointerEvents: categoriesOpen ? "auto" : "none",
                    transition: "opacity 0.18s ease, visibility 0.18s ease",
                    zIndex: 1200,
                  }}>
                  <Typography
                    sx={{
                      fontSize: 12,
                      fontWeight: 800,
                      color: MUTED,
                      mb: 1.5,
                      px: 0.5,
                    }}>
                    {t("categories")}
                  </Typography>
                  {categories.length > 0 ? (
                    <Box
                      sx={{
                        display: "grid",
                        gridTemplateColumns: categories.length > 1 ? "1fr 1fr" : "1fr",
                        gap: 0.5,
                      }}>
                      {categories.map((cat) => (
                        <Box
                          key={cat.id}
                          component={Link}
                          href={PageUrls.Website.BlogCategory(cat.slug)}
                          onClick={() => setCategoriesOpen(false)}
                          sx={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            gap: 1,
                            px: 1.5,
                            py: 1.1,
                            borderRadius: radii.md,
                            textDecoration: "none",
                            color: INK,
                            fontWeight: 700,
                            fontSize: 14,
                            transition: "background 0.15s, color 0.15s",
                            "&:hover": { bgcolor: "rgba(233,162,59,0.12)", color: YELLOW },
                          }}>
                          <Box component="span" sx={{ minWidth: 0 }}>
                            {cat.name}
                          </Box>
                          {typeof cat.blogs_count === "number" && (
                            <Box
                              component="span"
                              sx={{
                                color: MUTED,
                                fontSize: 12,
                                fontWeight: 600,
                                flexShrink: 0,
                                minWidth: 22,
                                textAlign: "center",
                              }}>
                              {cat.blogs_count}
                            </Box>
                          )}
                        </Box>
                      ))}
                    </Box>
                  ) : (
                    <Typography sx={{ color: MUTED, fontSize: 13, px: 0.5 }}>—</Typography>
                  )}
                </Box>
              </Box>

              <Box component={Link} href={PageUrls.Website.Contact} sx={linkSx(PageUrls.Website.Contact)}>
                {t("contact")}
              </Box>
            </Stack>

            <Box sx={{ display: { xs: "none", md: "flex" }, alignItems: "center", gap: 0.5 }}>
              <LanguageSwitcher variant="public" />
              <DarkMode variant="public" />
            </Box>

            <Box sx={{ display: { xs: "flex", md: "none" }, alignItems: "center", gap: 0.5 }}>
              <LanguageSwitcher variant="public" />
              <DarkMode variant="public" />
              <IconButton
                onClick={() => setMobileOpen(true)}
                aria-label={t("openMenu")}
                sx={{
                  border: `1px solid ${BORDER}`,
                  borderRadius: 2,
                  color: INK,
                }}>
                <MenuIcon />
              </IconButton>
            </Box>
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
          sx: { width: 320, p: 3, bgcolor: WHITE, color: INK },
        }}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          dir={isRtl ? "rtl" : "ltr"}
          sx={{ mb: 4 }}>
          <SiteLogo imageHeight={40} />
          <Stack direction="row" alignItems="center" spacing={0.5}>
            <LanguageSwitcher variant="public" />
            <DarkMode variant="public" />
            <IconButton onClick={() => setMobileOpen(false)} aria-label={t("closeMenu")} sx={{ color: INK }}>
              <CloseIcon />
            </IconButton>
          </Stack>
        </Stack>
        <Stack spacing={0.5} dir={isRtl ? "rtl" : "ltr"}>
          {navLinks
            .filter((item) => item.key !== "contact")
            .map((item) => (
              <Box
                key={item.key}
                component={Link}
                href={item.href}
                onClick={() => setMobileOpen(false)}
                sx={{
                  color: isActive(item.href) ? INK : MUTED,
                  bgcolor: isActive(item.href) ? "rgba(233,162,59,0.16)" : "transparent",
                  borderRadius: 2,
                  px: 2,
                  py: 1.5,
                  fontWeight: 700,
                  fontSize: 14,
                  textDecoration: "none",
                }}>
                {item.label}
              </Box>
            ))}

          <Box>
            <Box
              component="button"
              type="button"
              onClick={() => setMobileCategoriesOpen((v) => !v)}
              sx={{
                width: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                color: categoriesActive || mobileCategoriesOpen ? INK : MUTED,
                bgcolor: categoriesActive || mobileCategoriesOpen ? "rgba(233,162,59,0.16)" : "transparent",
                borderRadius: 2,
                px: 2,
                py: 1.5,
                fontWeight: 700,
                fontSize: 14,
                border: "none",
                cursor: "pointer",
                fontFamily: "inherit",
              }}>
              {t("categories")}
              <ExpandMoreIcon
                sx={{
                  fontSize: 18,
                  transform: mobileCategoriesOpen ? "rotate(180deg)" : "none",
                  transition: "transform 0.2s",
                }}
              />
            </Box>
            <Collapse in={mobileCategoriesOpen}>
              <Stack spacing={0.5} sx={{ pt: 0.5, pb: 1, ps: 1 }}>
                {categories.map((cat) => (
                  <Box
                    key={cat.id}
                    component={Link}
                    href={PageUrls.Website.BlogCategory(cat.slug)}
                    onClick={() => setMobileOpen(false)}
                    sx={{
                      color: MUTED,
                      borderRadius: 2,
                      px: 2,
                      py: 1.1,
                      fontWeight: 600,
                      fontSize: 13.5,
                      textDecoration: "none",
                      "&:hover": { color: INK, bgcolor: "rgba(41,37,29,0.04)" },
                    }}>
                    {cat.name}
                  </Box>
                ))}
                {categories.length === 0 && (
                  <Typography sx={{ px: 2, py: 1, color: MUTED, fontSize: 13 }}>—</Typography>
                )}
              </Stack>
            </Collapse>
          </Box>

          <Box
            component={Link}
            href={PageUrls.Website.Contact}
            onClick={() => setMobileOpen(false)}
            sx={{
              color: isActive(PageUrls.Website.Contact) ? INK : MUTED,
              bgcolor: isActive(PageUrls.Website.Contact) ? "rgba(233,162,59,0.16)" : "transparent",
              borderRadius: 2,
              px: 2,
              py: 1.5,
              fontWeight: 700,
              fontSize: 14,
              textDecoration: "none",
            }}>
            {t("contact")}
          </Box>
        </Stack>
      </Drawer>
    </>
  );
}
