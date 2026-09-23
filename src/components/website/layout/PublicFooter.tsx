"use client";

import React from "react";
import { Link } from "@/i18n/routing";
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
import { radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import {
  FOOTER_BADGES,
  FOOTER_CONTACT,
  FOOTER_LEGAL_LINKS,
  FOOTER_NAV_LINKS,
  FOOTER_SOCIAL_LINKS,
  type FooterSocialLink,
} from "./footerData";

const HEADING_SX = {
  color: WHITE,
  fontWeight: 700,
  fontSize: 14,
  letterSpacing: "0.04em",
  textTransform: "uppercase",
  mb: 2,
} as const;

const LINK_SX = {
  color: WHITE,
  fontSize: 14,
  fontWeight: 500,
  textDecoration: "none",
  width: "fit-content",
  opacity: 0.92,
  transition: "opacity 0.2s ease",
  "&:hover": { opacity: 1, textDecoration: "underline", textUnderlineOffset: 3 },
} as const;

const BODY_SX = {
  color: WHITE,
  fontSize: 14,
  lineHeight: 1.8,
  opacity: 0.92,
} as const;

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
  const year = new Date().getFullYear();

  return (
    <Box
      component="footer"
      sx={{
        bgcolor: YELLOW,
        mt: 8,
        color: WHITE,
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
                bgcolor: WHITE,
                borderRadius: radii.md,
                px: 2,
                py: 1.1,
                mb: 2.5,
              }}>
              <SiteLogo src={FOOTER_LOGO_SRC} imageHeight={40} />
            </Box>
            <Typography sx={{ ...BODY_SX, maxWidth: 360, mb: 2.5 }}>{t("description")}</Typography>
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
                    border: `1.5px solid ${WHITE}`,
                    color: WHITE,
                    borderRadius: radii.pill,
                    "&:hover": {
                      bgcolor: WHITE,
                      color: YELLOW,
                    },
                    "& svg": { fontSize: 18 },
                  }}>
                  <SocialIcon id={social.id} />
                </IconButton>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 2 }}>
            <Typography sx={HEADING_SX}>{t("columns.explore")}</Typography>
            <Stack spacing={1.5}>
              {FOOTER_NAV_LINKS.map((link) => (
                <Typography key={link.id} component={Link} href={link.href} sx={LINK_SX}>
                  {t(`nav.${link.labelKey}`)}
                </Typography>
              ))}
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, sm: 6, md: 3 }}>
            <Typography sx={HEADING_SX}>{t("columns.contact")}</Typography>
            <Stack spacing={1.75}>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <EmailOutlinedIcon sx={{ fontSize: 18, color: WHITE, mt: 0.35, opacity: 0.95 }} />
                <Typography
                  component="a"
                  href={FOOTER_CONTACT.emailHref}
                  sx={{ ...LINK_SX, wordBreak: "break-word" }}>
                  {FOOTER_CONTACT.email}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <PhoneOutlinedIcon sx={{ fontSize: 18, color: WHITE, mt: 0.35, opacity: 0.95 }} />
                <Typography component="a" href={FOOTER_CONTACT.phoneHref} sx={LINK_SX} dir="ltr">
                  {FOOTER_CONTACT.phone}
                </Typography>
              </Stack>
              <Stack direction="row" spacing={1.25} alignItems="flex-start">
                <PlaceOutlinedIcon sx={{ fontSize: 18, color: WHITE, mt: 0.35, opacity: 0.95 }} />
                <Typography sx={BODY_SX}>{FOOTER_CONTACT.address}</Typography>
              </Stack>
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, md: 3 }}>
            <Typography sx={HEADING_SX}>{t("columns.certifications")}</Typography>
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
                    borderRadius: radii.pill,
                    bgcolor: WHITE,
                    color: YELLOW,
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
            borderTop: `1px solid ${WHITE}`,
            mt: { xs: 4.5, md: 5.5 },
            pt: 2.5,
            textAlign: "center",
          }}>
          <Typography sx={{ ...BODY_SX, fontSize: 13 }}>
            {t("copyrightLine", { year, brand: t("brandName") })}
          </Typography>
        </Box>
      </Section>
    </Box>
  );
}
