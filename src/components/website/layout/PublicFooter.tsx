"use client";

import React from "react";
import { Link, usePathname } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import IconButton from "@mui/material/IconButton";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import InstagramIcon from "@mui/icons-material/Instagram";
import FacebookIcon from "@mui/icons-material/Facebook";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import XIcon from "@mui/icons-material/X";
import VerifiedOutlinedIcon from "@mui/icons-material/VerifiedOutlined";
import { useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import SiteLogo from "@/components/website/SiteLogo";
import { FOOTER_LOGO_SRC } from "@/lib/branding";
import { Section } from "@/components/website/ds";
import { useThemeMode } from "@/contexts/ThemeContext";
import {
  FOOTER_BADGES,
  FOOTER_CONTACT,
  FOOTER_LEGAL_LINKS,
  FOOTER_NAV_LINKS,
  FOOTER_SOCIAL_LINKS,
  type FooterSocialLink,
} from "./footerData";

function normalizePath(pathname: string | null): string {
  const clean = pathname?.replace(/^\/[a-z]{2}(?=\/)/, "") ?? "/";
  if (clean.length > 1 && clean.endsWith("/")) return clean.slice(0, -1);
  return clean || "/";
}

function isCurrentPath(pathname: string | null, href: string): boolean {
  const current = normalizePath(pathname);
  const target = normalizePath(href);
  return current === target || current.startsWith(`${target}/`);
}

function SocialIcon({ id }: { id: FooterSocialLink["id"] }) {
  switch (id) {
    case "instagram":
      return <InstagramIcon />;
    case "facebook":
      return <FacebookIcon />;
    case "linkedin":
      return <LinkedInIcon />;
    case "x":
      return <XIcon />;
    default:
      return null;
  }
}

export default function PublicFooter() {
  const t = useTranslations("common.website.footer");
  const { isDarkMode } = useThemeMode();
  const pathname = usePathname();
  const year = new Date().getFullYear();

  const chromeBg = isDarkMode ? "var(--paper-100)" : "var(--ink-900)";
  const chromeFg = isDarkMode ? "var(--ink-900)" : "var(--paper-0)";
  const chromeMuted = isDarkMode ? "var(--ink-700)" : "color-mix(in srgb, var(--paper-0) 72%, transparent)";
  const chromeLine = isDarkMode ? "var(--line)" : "color-mix(in srgb, var(--paper-0) 22%, transparent)";

  const headingSx = {
    color: chromeFg,
    fontWeight: 700,
    fontSize: 14,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
    mb: 2,
  } as const;

  const linkSx = {
    color: chromeMuted,
    fontSize: 14,
    fontWeight: 500,
    textDecoration: "none",
    width: "fit-content",
    transition: "color 0.2s ease",
    "&:hover": { color: "var(--yellow-500)" },
  } as const;

  const linkSxFor = (href: string) => {
    const active = isCurrentPath(pathname, href);
    return {
      ...linkSx,
      color: active ? "var(--yellow-500)" : chromeMuted,
      fontWeight: active ? 700 : 500,
    } as const;
  };

  const bodySx = {
    color: chromeMuted,
    fontSize: 14,
    lineHeight: 1.8,
  } as const;

  return (
    <Box
      component="footer"
      sx={{
        bgcolor: chromeBg,
        color: chromeFg,
        mt: 8,
      }}>
      <Section component="div" sx={{ pt: { xs: 5, md: 7 }, pb: { xs: 3, md: 4 } }}>
        <Grid container spacing={{ xs: 4, md: 5 }}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Box
              component={Link}
              href={PageUrls.Website.Home}
              aria-label={t("brandHomeAria")}
              sx={{
                display: "inline-flex",
                bgcolor: "var(--paper-0)",
                borderRadius: "var(--radius-md)",
                px: 2,
                py: 1.1,
                mb: 2.5,
                border: "1px solid var(--line)",
              }}>
              <SiteLogo src={FOOTER_LOGO_SRC} imageHeight={40} />
            </Box>
            <Typography sx={{ ...bodySx, maxWidth: 360, mb: 2.5 }}>{t("description")}</Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              {FOOTER_SOCIAL_LINKS.map((social) => (
                <IconButton
                  key={social.id}
                  component="a"
                  href={social.href}
                  aria-label={t(`social.${social.labelKey}`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  sx={{
                    width: 40,
                    height: 40,
                    border: `1.5px solid ${chromeLine}`,
                    color: chromeFg,
                    borderRadius: "var(--radius-pill)",
                    "&:hover": {
                      borderColor: "var(--yellow-500)",
                      bgcolor: "var(--yellow-500)",
                      color: "var(--ink-900)",
                    },
                    "& svg": { fontSize: 18 },
                  }}>
                  <SocialIcon id={social.id} />
                </IconButton>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 2 }}>
            <Typography sx={headingSx}>{t("columns.explore")}</Typography>
            <Stack spacing={1.5}>
              {FOOTER_NAV_LINKS.map((link) => (
                <Typography
                  key={link.id}
                  component={Link}
                  href={link.href}
                  aria-current={isCurrentPath(pathname, link.href) ? "page" : undefined}
                  sx={linkSxFor(link.href)}>
                  {t(`nav.${link.labelKey}`)}
                </Typography>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography sx={headingSx}>{t("columns.contact")}</Typography>
            <Stack spacing={1.75}>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <EmailOutlinedIcon sx={{ fontSize: 18, color: "var(--yellow-500)", mt: 0.35 }} />
                <Typography
                  component="a"
                  href={FOOTER_CONTACT.emailHref}
                  sx={{ ...linkSx, wordBreak: "break-word" }}>
                  {FOOTER_CONTACT.email}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <PhoneOutlinedIcon sx={{ fontSize: 18, color: "var(--yellow-500)", mt: 0.35 }} />
                <Typography component="a" href={FOOTER_CONTACT.phoneHref} sx={linkSx} dir="ltr">
                  {FOOTER_CONTACT.phone}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <PlaceOutlinedIcon sx={{ fontSize: 18, color: "var(--yellow-500)", mt: 0.35 }} />
                <Typography sx={bodySx}>{FOOTER_CONTACT.address}</Typography>
              </Stack>
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, md: 3 }}>
            <Typography sx={headingSx}>{t("columns.certifications")}</Typography>
            <Stack direction="row" flexWrap="wrap" useFlexGap spacing={1}>
              {FOOTER_BADGES.map((badge) => (
                <Box
                  key={badge.id}
                  sx={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 0.75,
                    px: 1.25,
                    py: 0.75,
                    borderRadius: "var(--radius-pill)",
                    bgcolor: "var(--yellow-500)",
                    color: "var(--ink-900)",
                    border: "1px solid var(--yellow-600)",
                    fontSize: 12,
                    fontWeight: 700,
                    lineHeight: 1.2,
                  }}>
                  <VerifiedOutlinedIcon sx={{ fontSize: 15 }} />
                  {t(`badges.${badge.labelKey}`)}
                </Box>
              ))}
            </Stack>
          </Grid>
        </Grid>

        <Box
          sx={{
            borderTop: `1px solid ${chromeLine}`,
            mt: { xs: 4.5, md: 5.5 },
            pt: 2.5,
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1.5,
          }}>
          <Typography sx={{ ...bodySx, fontSize: 13, textAlign: { xs: "center", sm: "start" } }}>
            {t("copyrightLine", { year, brand: t("brandName") })}
          </Typography>
          <Stack direction="row" spacing={2} flexWrap="wrap" useFlexGap justifyContent="center">
            {FOOTER_LEGAL_LINKS.map((link) => (
              <Typography
                key={link.id}
                component={Link}
                href={link.href}
                aria-current={isCurrentPath(pathname, link.href) ? "page" : undefined}
                sx={{ ...linkSxFor(link.href), fontSize: 13 }}>
                {t(`links.${link.labelKey}`)}
              </Typography>
            ))}
          </Stack>
        </Box>
      </Section>
    </Box>
  );
}
