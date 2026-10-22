"use client";

/**
 * Living brand book — demos only. Visual truth lives in:
 * - `src/styles/design-tokens.css` + `GerdaloUI.ts`
 * - `src/components/website/ds/muiButtonTheme.ts` (via createAppTheme)
 * - `src/components/website/ds/*` and shared website components
 * Do not invent demo-only button/color styles here; edit those sources so the whole site updates.
 */

import React from "react";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";
import InstagramIcon from "@mui/icons-material/Instagram";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Section, SocialIconButton } from "@/components/website/ds";
import PageHero from "@/components/website/PageHero";
import SiteLogo from "@/components/website/SiteLogo";
import WebsiteBreadcrumbs from "@/components/website/WebsiteBreadcrumbs";
import SectionLabel from "@/components/website/homepage/SectionLabel";
import {
  BORDER,
  CREAM,
  INK,
  MUTED,
  ON_ACCENT,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";
import { PageUrls } from "@/lib/pages";

const COLOR_SWATCHES = [
  { name: "yellow-500", varName: "--yellow-500", value: "#FFC900" },
  { name: "yellow-600", varName: "--yellow-600", value: "#D9A400" },
  { name: "yellow-100", varName: "--yellow-100", value: "#FFF6D6" },
  { name: "ink-900", varName: "--ink-900", value: "#1C1A14" },
  { name: "ink-700", varName: "--ink-700", value: "#4A4536" },
  { name: "ink-400", varName: "--ink-400", value: "#8A8578" },
  { name: "paper-0", varName: "--paper-0", value: "#FFFDF7" },
  { name: "paper-100", varName: "--paper-100", value: "#FFF9E8" },
  { name: "line", varName: "--line", value: "#ECE3C8" },
  { name: "success", varName: "--success", value: "#1F7A44" },
  { name: "warning", varName: "--warning", value: "#B5760A" },
  { name: "danger", varName: "--danger", value: "#B23A2E" },
] as const;

const RADIUS_SAMPLES = [
  { name: "sm", token: radii.sm },
  { name: "md", token: radii.md },
  { name: "lg", token: radii.lg },
  { name: "pill", token: radii.pill },
] as const;

const BUTTON_VARIANTS = ["contained", "outlined", "text", "dark", "soft"] as const;
const BUTTON_SIZES = ["small", "medium", "large"] as const;

function BlockTitle({ children }: { children: React.ReactNode }) {
  return (
    <Typography
      component="h2"
      sx={{
        m: 0,
        mb: 1,
        color: INK,
        fontWeight: 800,
        fontSize: { xs: 22, md: 26 },
        letterSpacing: "-0.02em",
      }}>
      {children}
    </Typography>
  );
}

function BlockLead({ children }: { children: React.ReactNode }) {
  return (
    <Typography sx={{ m: 0, mb: 3, color: MUTED, fontSize: 15, maxWidth: 560, lineHeight: 1.55 }}>
      {children}
    </Typography>
  );
}

function ShowcaseBlock({
  id,
  title,
  lead,
  children,
}: {
  id: string;
  title: string;
  lead: string;
  children: React.ReactNode;
}) {
  return (
    <Box
      id={id}
      component="section"
      sx={{
        py: { xs: 5, md: 7 },
        borderTop: `1px solid ${BORDER}`,
      }}>
      <BlockTitle>{title}</BlockTitle>
      <BlockLead>{lead}</BlockLead>
      {children}
    </Box>
  );
}

export default function DesignSystemPage() {
  const t = useTranslations("common.website.designSystem");

  return (
    <Box sx={{ bgcolor: WHITE, color: INK, pb: { xs: 8, md: 12 } }}>
      <Box
        sx={{
          bgcolor: CREAM,
          borderBottom: `1px solid ${BORDER}`,
          pt: { xs: 5, md: 7 },
          pb: { xs: 5, md: 6 },
        }}>
        <Section>
          <Box sx={{ mb: 2.5 }}>
            <SiteLogo imageHeight={44} />
          </Box>
          <Typography
            component="h1"
            sx={{
              m: 0,
              mb: 1.25,
              fontWeight: 800,
              fontSize: { xs: 28, md: 36 },
              letterSpacing: "-0.03em",
              lineHeight: 1.15,
            }}>
            {t("title")}
          </Typography>
          <Typography sx={{ m: 0, color: MUTED, fontSize: 16, maxWidth: 520, lineHeight: 1.55 }}>
            {t("subtitle")}
          </Typography>
        </Section>
      </Box>

      <Section>
        <ShowcaseBlock id="color" title={t("color.title")} lead={t("color.lead")}>
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "repeat(2, 1fr)",
                sm: "repeat(3, 1fr)",
                md: "repeat(4, 1fr)",
              },
              gap: 2,
            }}>
            {COLOR_SWATCHES.map((swatch) => (
              <Box key={swatch.name} sx={{ minWidth: 0 }}>
                <Box
                  sx={{
                    height: 72,
                    borderRadius: radii.md,
                    bgcolor: `var(${swatch.varName})`,
                    border: `1px solid ${BORDER}`,
                    mb: 1,
                  }}
                />
                <Typography sx={{ fontWeight: 700, fontSize: 13, color: INK }}>{swatch.name}</Typography>
                <Typography sx={{ fontSize: 12, color: MUTED, fontFamily: "monospace" }}>
                  {swatch.value}
                </Typography>
              </Box>
            ))}
          </Box>
        </ShowcaseBlock>

        <ShowcaseBlock id="typography" title={t("typography.title")} lead={t("typography.lead")}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <Typography sx={{ m: 0, fontWeight: 800, fontSize: { xs: 32, md: 40 }, letterSpacing: "-0.03em" }}>
              {t("typography.display")}
            </Typography>
            <Typography sx={{ m: 0, fontWeight: 800, fontSize: { xs: 22, md: 26 } }}>
              {t("typography.section")}
            </Typography>
            <Typography sx={{ m: 0, fontWeight: 700, fontSize: 17 }}>{t("typography.subsection")}</Typography>
            <Typography sx={{ m: 0, fontSize: 15, lineHeight: 1.6, maxWidth: 560 }}>
              {t("typography.body")}
            </Typography>
            <Typography sx={{ m: 0, fontSize: 14, color: MUTED }}>{t("typography.muted")}</Typography>
            <SectionLabel>{t("typography.sectionLabel")}</SectionLabel>
          </Box>
        </ShowcaseBlock>

        <ShowcaseBlock id="radii-shadow" title={t("radiiShadow.title")} lead={t("radiiShadow.lead")}>
          <Box sx={{ display: "flex", flexWrap: "wrap", gap: 2.5, mb: 3 }}>
            {RADIUS_SAMPLES.map((sample) => (
              <Box key={sample.name} sx={{ textAlign: "center" }}>
                <Box
                  sx={{
                    width: 72,
                    height: 72,
                    bgcolor: YELLOW,
                    borderRadius: sample.token,
                    border: "1px solid var(--yellow-600)",
                    mb: 1,
                  }}
                />
                <Typography sx={{ fontSize: 12, fontWeight: 700 }}>{sample.name}</Typography>
              </Box>
            ))}
          </Box>
          <Box
            sx={{
              width: "100%",
              maxWidth: 280,
              height: 88,
              borderRadius: radii.lg,
              bgcolor: WHITE,
              border: `1px solid ${BORDER}`,
              boxShadow: softShadow,
              display: "grid",
              placeItems: "center",
            }}>
            <Typography sx={{ fontWeight: 700, fontSize: 13 }}>{t("radiiShadow.shadowCard")}</Typography>
          </Box>
        </ShowcaseBlock>

        <ShowcaseBlock id="buttons" title={t("buttons.title")} lead={t("buttons.lead")}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 3.5 }}>
            {BUTTON_VARIANTS.map((variant) => (
              <Box key={variant}>
                <Typography
                  sx={{
                    mb: 1.5,
                    fontWeight: 700,
                    fontSize: 13,
                    textTransform: "uppercase",
                    letterSpacing: "0.06em",
                    color: MUTED,
                  }}>
                  {t(`buttons.variants.${variant}`)}
                </Typography>
                <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 1.5 }}>
                  {BUTTON_SIZES.map((size) => (
                    <Button key={`${variant}-${size}`} variant={variant} size={size}>
                      {t(`buttons.sizes.${size}`)}
                    </Button>
                  ))}
                  <Button variant={variant} size="medium" disabled>
                    {t("buttons.disabled")}
                  </Button>
                  {variant === "contained" ? (
                    <Button
                      variant="contained"
                      size="medium"
                      startIcon={<SearchRoundedIcon sx={{ fontSize: 18 }} />}>
                      {t("buttons.withIcon")}
                    </Button>
                  ) : null}
                </Box>
              </Box>
            ))}
          </Box>
        </ShowcaseBlock>

        <ShowcaseBlock id="elements" title={t("elements.title")} lead={t("elements.lead")}>
          <Box sx={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>{t("elements.siteLogo")}</Typography>
              <SiteLogo imageHeight={40} />
            </Box>

            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>
                {t("elements.breadcrumbs")}
              </Typography>
              <WebsiteBreadcrumbs
                items={[
                  { label: t("breadcrumb"), href: PageUrls.Website.UI },
                  { label: t("elements.breadcrumbsCurrent") },
                ]}
              />
            </Box>

            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>{t("elements.socialIcon")}</Typography>
              <Box sx={{ display: "flex", gap: 1.5 }}>
                <SocialIconButton href="https://instagram.com" label="Instagram">
                  <InstagramIcon />
                </SocialIconButton>
                <Box
                  sx={{
                    display: "inline-flex",
                    p: 1.5,
                    borderRadius: radii.md,
                    bgcolor: INK,
                  }}>
                  <SocialIconButton href="https://instagram.com" label={t("elements.socialDark")} tone="dark">
                    <InstagramIcon />
                  </SocialIconButton>
                </Box>
              </Box>
            </Box>

            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>{t("elements.section")}</Typography>
              <Box
                sx={{
                  border: `1px dashed ${BORDER}`,
                  borderRadius: radii.lg,
                  py: 2,
                  bgcolor: CREAM,
                }}>
                <Section>
                  <Typography sx={{ fontSize: 14, color: MUTED }}>{t("elements.sectionHint")}</Typography>
                </Section>
              </Box>
            </Box>

            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>{t("elements.pageHero")}</Typography>
              <Box
                sx={{
                  border: `1px solid ${BORDER}`,
                  borderRadius: radii.lg,
                  overflow: "hidden",
                }}>
                <PageHero
                  label={t("elements.pageHeroLabel")}
                  title={t("elements.pageHeroTitle")}
                  subtitle={t("elements.pageHeroSubtitle")}
                  variant="left"
                  pt={{ xs: 4, md: 5 }}
                  pb={{ xs: 4, md: 5 }}
                />
              </Box>
            </Box>

            <Box>
              <Typography sx={{ mb: 1.5, fontWeight: 700, fontSize: 14 }}>{t("elements.accentChip")}</Typography>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  px: 1.4,
                  py: 0.55,
                  borderRadius: radii.pill,
                  bgcolor: YELLOW,
                  color: ON_ACCENT,
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  border: "1px solid var(--yellow-600)",
                }}>
                {t("elements.badge")}
              </Box>
            </Box>
          </Box>
        </ShowcaseBlock>
      </Section>
    </Box>
  );
}
