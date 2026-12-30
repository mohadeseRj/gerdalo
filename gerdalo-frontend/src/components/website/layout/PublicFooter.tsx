"use client";
import { useAuth } from "@/contexts/AuthContext";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import { Link, usePathname } from "@/i18n/routing";
import Accordion from "@mui/material/Accordion";
import AccordionDetails from "@mui/material/AccordionDetails";
import AccordionSummary from "@mui/material/AccordionSummary";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import TelegramIcon from "@mui/icons-material/Telegram";
import InstagramIcon from "@mui/icons-material/Instagram";
import FacebookIcon from "@mui/icons-material/Facebook";
import LinkedInIcon from "@mui/icons-material/LinkedIn";
import XIcon from "@mui/icons-material/X";
import { useLocale, useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import SiteLogo from "@/components/website/SiteLogo";
import { SocialIconButton } from "@/components/website/ds";
import { contentContainerSx } from "@/components/website/GerdaloUI";
import { useThemeMode } from "@/contexts/ThemeContext";
import {
  FOOTER_BADGES,
  FOOTER_COLUMNS,
  FOOTER_SOCIAL_LINKS,
  type FooterNavLink,
  type FooterSocialLink,
} from "./footerData";
import apiClient from "@/lib/api-client";
import { getSiteContent, type FooterContent } from "@/lib/site-content";

const SOCIAL_ICONS = {
  instagram: InstagramIcon,
  telegram: TelegramIcon,
  bale: null,
  eitaa: null,
  rubika: null,
  facebook: FacebookIcon,
  linkedin: LinkedInIcon,
  x: XIcon,
} as const;

function copyrightYear(locale: string): string {
  const isFa = locale.startsWith("fa");
  return new Intl.DateTimeFormat(isFa ? "fa-IR" : "en-US", {
    year: "numeric",
    ...(isFa ? { calendar: "persian" as const } : {}),
  }).format(new Date());
}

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
  const Icon = SOCIAL_ICONS[id];
  return Icon ? <Icon /> : null;
}

// Published footer content, or the draft when an admin opens a page with ?preview.
function useFooterContent(locale: string) {
  const [content, setContent] = useState<FooterContent | null>(null);
  useEffect(() => {
    let active = true;
    const load = new URLSearchParams(window.location.search).has("preview")
      ? apiClient<FooterContent>(`/v1/website/site-content/footer/preview?locale=${locale}`, { cache: "no-store", disable401Redirect: true })
        .catch(() => getSiteContent<FooterContent>("footer", locale))
      : getSiteContent<FooterContent>("footer", locale);
    load.then(data => { if (active) setContent(data); });
    return () => { active = false; };
  }, [locale]);
  return content;
}

export default function PublicFooter() {
  const t = useTranslations("common.website.footer");
  const { isAuthenticated } = useAuth();
  const locale = useLocale();
  const content = useFooterContent(locale);
  const { isDarkMode } = useThemeMode();
  const pathname = usePathname();
  const year = copyrightYear(locale);
  const [expanded, setExpanded] = useState<string | false>(false);

  const chromeBg = isDarkMode ? "var(--paper-100)" : "var(--ink-900)";
  const chromeFg = isDarkMode ? "var(--ink-900)" : "var(--paper-0)";
  const chromeMuted = isDarkMode ? "var(--ink-700)" : "color-mix(in srgb, var(--paper-0) 72%, transparent)";
  const chromeLine = isDarkMode ? "var(--line)" : "color-mix(in srgb, var(--paper-0) 22%, transparent)";
  const homeTopRadius = { xs: "40px", sm: "56px", md: "72px", lg: "96px" };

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

  const bodySx = {
    color: chromeMuted,
    fontSize: 14,
    lineHeight: 1.8,
  } as const;

  const brandBlock = (centered = false) => (
    <Box
      sx={
        centered
          ? { display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }
          : undefined
      }>
      <Box
        component={Link} prefetch={false}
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
        <SiteLogo imageHeight={40} />
      </Box>
      <Typography sx={{ ...bodySx, maxWidth: 360 }}>{content?.description ?? t("description")}</Typography>
    </Box>
  );

  const renderLinks = (links: FooterNavLink[]) => (
    <Stack spacing={1.5}>
      {links.map((link) => {
        const active = isCurrentPath(pathname, link.href);
        return (
          <Typography
            key={link.id}
            component={Link} prefetch={false}
            href={link.id === "account" && !isAuthenticated ? "/login/" : link.href}
            aria-current={active ? "page" : undefined}
            sx={{
              ...linkSx,
              color: active ? "var(--yellow-500)" : chromeMuted,
              fontWeight: active ? 700 : 500,
            }}>
            {t(`nav.${link.labelKey}`)}
          </Typography>
        );
      })}
    </Stack>
  );

  const socialButtons = (
    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap justifyContent="center">
      {FOOTER_SOCIAL_LINKS.map((social) => ({ ...social, href: content ? content.social[social.id] : social.href }))
        .filter((social): social is typeof social & { href: string } => !!social.href).map((social) => (
        <SocialIconButton
          key={social.id}
          href={social.href}
          label={t(`social.${social.labelKey}`)}
          tone="dark">
          {["bale", "eitaa", "rubika"].includes(social.id)
            ? <Typography component="span" fontWeight={700}>{t(`social.${social.labelKey}`).slice(0, 1)}</Typography>
            : <SocialIcon id={social.id} />}
        </SocialIconButton>
      ))}
    </Stack>
  );

  const badges = (
    <Stack
      direction="row"
      flexWrap="wrap"
      useFlexGap
      spacing={1.5}
      justifyContent="center"
      alignItems="center">
      {FOOTER_BADGES.map((badge) => (
        <Box
          key={badge.id}
          {...(content?.badges[badge.id]
            ? { component: "a", href: content.badges[badge.id]!, target: "_blank", rel: "noopener noreferrer" }
            : { component: "span" })}
          sx={{
            display: "inline-flex",
            lineHeight: 0,
            borderRadius: "var(--radius-sm)",
            overflow: "hidden",
            bgcolor: "#ffffff",
          }}>
          <Image
            src={badge.src}
            alt={t(`badges.${badge.labelKey}`)}
            width={badge.width}
            height={badge.height}
            style={{ display: "block", width: badge.width, height: badge.height }}
          />
        </Box>
      ))}
    </Stack>
  );

  return (
    <Box
      component="footer"
      data-ui="classic"
      sx={{
        width: "100%",
        mb: 0,
        bgcolor: chromeBg,
        color: chromeFg,
        borderTopLeftRadius: homeTopRadius,
        borderTopRightRadius: homeTopRadius,
        position: "relative",
        zIndex: 1,
      }}>
      <Box
        sx={{
          ...contentContainerSx,
          pt: { xs: 5, md: 7 },
          pb: { xs: 3, md: 4 },
        }}>
        <Box sx={{ display: { xs: "none", md: "block" } }}>
          <Grid container spacing={5}>
            <Grid size={{ md: 4 }}>{brandBlock()}</Grid>
            {FOOTER_COLUMNS.map((column) => (
              <Grid key={column.id} size={{ md: 2.66 }}>
                <Typography sx={headingSx}>{t(`columns.${column.titleKey}`)}</Typography>
                {renderLinks(column.links)}
              </Grid>
            ))}
          </Grid>
        </Box>

        <Box sx={{ display: { xs: "block", md: "none" }, textAlign: "center" }}>
          <Box sx={{ mb: 1 }}>{brandBlock(true)}</Box>
          {FOOTER_COLUMNS.map((column) => (
            <Accordion
              key={column.id}
              disableGutters
              elevation={0}
              expanded={expanded === column.id}
              onChange={(_, isExpanded) => setExpanded(isExpanded ? column.id : false)}
              sx={{
                bgcolor: "transparent",
                color: chromeFg,
                border: "none",
                borderRadius: "0 !important",
                borderBottom: `1px solid ${chromeLine}`,
                overflow: "visible",
                "&:not(:last-of-type)": { mb: 0 },
                "&:before": { display: "none" },
                "& .MuiAccordionSummary-root": {
                  px: 0,
                  minHeight: 52,
                  bgcolor: "transparent",
                  borderBottom: "none",
                  "&:hover": { bgcolor: "transparent" },
                  "&.Mui-expanded": { bgcolor: "transparent", borderBottom: "none" },
                  "&.Mui-focusVisible": { bgcolor: "transparent" },
                },
                "& .MuiAccordionDetails-root": {
                  px: 0,
                  pb: 2.5,
                  bgcolor: "transparent",
                },
              }}>
              <AccordionSummary
                expandIcon={<ExpandMoreIcon sx={{ color: chromeFg }} />}
                aria-controls={`footer-${column.id}-content`}
                id={`footer-${column.id}-header`}>
                <Typography sx={{ ...headingSx, mb: 0, textTransform: "none", letterSpacing: 0 }}>
                  {t(`columns.${column.titleKey}`)}
                </Typography>
              </AccordionSummary>
              <AccordionDetails>{renderLinks(column.links)}</AccordionDetails>
            </Accordion>
          ))}
        </Box>

        <Box
          sx={{
            mt: { xs: 2, md: 5.5 },
            pt: 2.5,
            display: "flex",
            flexDirection: "row",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: { xs: "center", md: "space-between" },
            gap: 2,
          }}>
          {socialButtons}
          {badges}
        </Box>

        <Box
          sx={{
            borderTop: `1px solid ${chromeLine}`,
            mt: 2.5,
            pt: 2.5,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}>
          <Typography sx={{ ...bodySx, fontSize: 13, textAlign: "center" }}>
            {t("copyrightLine", { year, brand: t("brandName") })}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
