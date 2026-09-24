"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import InstagramIcon from "@mui/icons-material/Instagram";
import TelegramIcon from "@mui/icons-material/Telegram";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import { useTranslations } from "next-intl";
import { Section, SocialIconButton } from "@/components/website/ds";
import { FullWidthLayout } from "@/components/website/layout";
import { CONTACT_INFO, CONTACT_SOCIAL_LINKS } from "@/lib/contact-info";
import { useInView } from "@/hooks/useInView";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
import { animate } from "@/components/website/homepage/animations";
import ContactForm from "./ContactForm";
import {
  BORDER,
  INK,
  MUTED,
  radii,
  softShadow,
  SOFT,
  WHITE,
  YELLOW,
  yellowUnderlineSx,
} from "@/components/website/GerdaloUI";

export default function ContactPageClient() {
  const t = useTranslations("common.website.contact");
  const reduced = useReducedMotion();

  const heroView = useInView(0.12, true);
  const infoView = useInView(0.1, true);
  const formView = useInView(0.1, true);

  const detailItems = [
    {
      label: t("details.email"),
      value: CONTACT_INFO.email,
      href: CONTACT_INFO.emailHref,
    },
    {
      label: t("details.phone"),
      value: CONTACT_INFO.phone,
      href: CONTACT_INFO.phoneHref,
    },
    {
      label: t("details.address"),
      value: t("addressCity"),
      href: null,
    },
    {
      label: t("details.hours"),
      value: t("hoursValue"),
      href: null,
    },
  ] as const;

  return (
    <Box
      sx={{
        bgcolor: WHITE,
        overflowX: "clip",
        maxWidth: "100%",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root, & .MuiInputBase-root, & .MuiInputLabel-root": {
          fontFamily: "var(--fontFamily)",
        },
      }}>
      {/* Hero */}
      <FullWidthLayout sx={{ position: "relative", overflow: "clip", isolation: "isolate", bgcolor: WHITE }}>
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            top: { xs: -24, md: -32 },
            insetInlineStart: { xs: -16, md: -24 },
            width: { xs: 140, md: 200 },
            height: { xs: 140, md: 200 },
            borderRadius: "50%",
            bgcolor: "color-mix(in srgb, var(--yellow-500) 14%, transparent)",
            filter: "blur(28px)",
            pointerEvents: "none",
          }}
        />
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            insetInlineEnd: { xs: 24, md: "12%" },
            top: { xs: 48, md: 88 },
            width: { xs: 88, md: 140 },
            height: { xs: 88, md: 140 },
            borderRadius: radii.lg,
            border: `1px solid ${BORDER}`,
            bgcolor: "color-mix(in srgb, var(--yellow-500) 10%, var(--paper-0))",
            transform: "rotate(12deg)",
            pointerEvents: "none",
            display: { xs: "none", sm: "block" },
          }}
        />
        <Box
          aria-hidden
          sx={{
            position: "absolute",
            insetInlineEnd: { md: "18%" },
            bottom: { md: 80 },
            width: 48,
            height: 48,
            borderRadius: "50%",
            bgcolor: YELLOW,
            opacity: 0.85,
            pointerEvents: "none",
            display: { xs: "none", md: "block" },
          }}
        />

        <Section
          component="header"
          sx={{
            position: "relative",
            zIndex: 1,
            pt: { xs: 8, md: 12 },
            pb: { xs: 6, md: 9 },
            textAlign: "center",
          }}>
          <Box ref={heroView.ref}>
            <Typography
              component="p"
              sx={{
                ...yellowUnderlineSx,
                color: INK,
                fontSize: 13,
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                mb: 3,
                display: "inline-block",
                ...animate(heroView.inView, reduced, 0),
              }}>
              {t("heroLabel")}
            </Typography>
            <Typography
              component="h1"
              sx={{
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 36, sm: 48, md: 64 },
                lineHeight: 1.15,
                mb: 2.5,
                ...animate(heroView.inView, reduced, 80),
              }}>
              {t("pageTitle")}
            </Typography>
            <Typography
              sx={{
                color: MUTED,
                fontSize: { xs: 15, md: 17 },
                lineHeight: 1.85,
                maxWidth: 480,
                mx: "auto",
                whiteSpace: "pre-line",
                ...animate(heroView.inView, reduced, 150),
              }}>
              {t("pageDescription")}
            </Typography>
          </Box>
        </Section>
      </FullWidthLayout>

      {/* Info + map */}
      <FullWidthLayout sx={{ bgcolor: SOFT, py: { xs: 4, md: 5.5 } }}>
        <Section>
          <Box ref={infoView.ref}>
            <Grid container spacing={{ xs: 3, md: 4 }} alignItems="stretch">
              <Grid size={{ xs: 12, md: 5 }} sx={{ ...animate(infoView.inView, reduced, 0) }}>
                <Typography
                  component="h2"
                  sx={{
                    color: INK,
                    fontWeight: 800,
                    fontSize: { xs: 20, md: 24 },
                    lineHeight: 1.35,
                    mb: 1.25,
                  }}>
                  {t("mainTitle")}
                </Typography>
                <Typography
                  sx={{
                    color: MUTED,
                    fontSize: { xs: 13, md: 13.5 },
                    lineHeight: 1.75,
                    mb: 2.5,
                    maxWidth: 400,
                    whiteSpace: "pre-line",
                  }}>
                  {t("mainBody")}
                </Typography>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "max-content minmax(0, 1fr)",
                    columnGap: { xs: 2, md: 2.5 },
                    rowGap: 2.5,
                    alignItems: "start",
                  }}>
                  {detailItems.map((item) => (
                    <React.Fragment key={item.label}>
                      <Typography
                        sx={{
                          color: MUTED,
                          fontSize: 11,
                          fontWeight: 500,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                          lineHeight: 1.55,
                          pt: 0.15,
                        }}>
                        {item.label}
                      </Typography>
                      {item.href ? (
                        <Typography
                          component="a"
                          href={item.href}
                          dir="ltr"
                          sx={{
                            color: INK,
                            fontWeight: 700,
                            fontSize: 13.5,
                            textDecoration: "none",
                            borderBottom: `1px solid transparent`,
                            transition: "border-color 0.2s ease",
                            lineHeight: 1.55,
                            justifySelf: "start",
                            "&:hover": { borderBottomColor: YELLOW },
                          }}>
                          {item.value}
                        </Typography>
                      ) : (
                        <Typography
                          sx={{
                            color: INK,
                            fontWeight: 700,
                            fontSize: 13.5,
                            whiteSpace: "pre-line",
                            lineHeight: 1.55,
                          }}>
                          {item.value}
                        </Typography>
                      )}
                    </React.Fragment>
                  ))}

                  <Typography
                    sx={{
                      color: MUTED,
                      fontSize: 11,
                      fontWeight: 500,
                      letterSpacing: "0.04em",
                      textTransform: "uppercase",
                      lineHeight: 1.55,
                      pt: 0.85,
                    }}>
                    {t("details.social")}
                  </Typography>
                  <Box sx={{ display: "flex", flexWrap: "wrap", gap: 1, alignItems: "center" }}>
                    {CONTACT_SOCIAL_LINKS.map((item) => (
                      <SocialIconButton
                        key={item.id}
                        href={item.href}
                        label={t(`social.${item.labelKey}`)}>
                        <SocialChannelIcon id={item.id} />
                      </SocialIconButton>
                    ))}
                  </Box>
                </Box>
              </Grid>

              <Grid size={{ xs: 12, md: 7 }} sx={{ ...animate(infoView.inView, reduced, 100) }}>
                <Box sx={{ height: "100%", display: "flex", flexDirection: "column", gap: 1.25 }}>
                  <Box>
                    <Typography
                      component="h2"
                      sx={{ color: INK, fontWeight: 800, fontSize: { xs: 18, md: 20 }, mb: 0.5 }}>
                      {t("locationTitle")}
                    </Typography>
                    <Typography sx={{ color: MUTED, fontSize: 13, lineHeight: 1.6 }}>
                      {t("locationSubtitle")}
                    </Typography>
                  </Box>
                  <Box sx={{ flex: 1, minHeight: { xs: 200, md: 220 } }}>
                    <MapPlaceholder label={t("mapLabel")} fill />
                  </Box>
                </Box>
              </Grid>
            </Grid>
          </Box>
        </Section>
      </FullWidthLayout>

      {/* Form */}
      <Section sx={{ py: { xs: 6, md: 9 } }}>
        <Box ref={formView.ref} sx={{ maxWidth: 960, mx: "auto", ...animate(formView.inView, reduced, 0) }}>
          <ContactForm />
        </Box>
      </Section>
    </Box>
  );
}

function SocialChannelIcon({ id }: { id: (typeof CONTACT_SOCIAL_LINKS)[number]["id"] }) {
  switch (id) {
    case "telegram":
      return <TelegramIcon />;
    case "whatsapp":
      return <WhatsAppIcon />;
    case "instagram":
      return <InstagramIcon />;
    case "bale":
      return <BaleIcon />;
    default:
      return null;
  }
}

/** Minimal Bale mark — placeholder until a brand asset is supplied. */
function BaleIcon() {
  return (
    <Box
      component="svg"
      viewBox="0 0 24 24"
      aria-hidden
      sx={{ width: 20, height: 20, display: "block" }}>
      <path
        fill="currentColor"
        d="M12 2.5c-5.2 0-9.5 3.9-9.5 8.7 0 2.7 1.3 5.1 3.4 6.7v3.1c0 .4.5.7.8.4l3.2-2.2c.7.2 1.4.3 2.1.3 5.2 0 9.5-3.9 9.5-8.7S17.2 2.5 12 2.5zm-3.2 7.4h6.4c.4 0 .7.3.7.7s-.3.7-.7.7H8.8c-.4 0-.7-.3-.7-.7s.3-.7.7-.7zm0 3.2h4.4c.4 0 .7.3.7.7s-.3.7-.7.7H8.8c-.4 0-.7-.3-.7-.7s.3-.7.7-.7z"
      />
    </Box>
  );
}

function MapPlaceholder({ label, fill = false }: { label: string; fill?: boolean }) {
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: "relative",
        height: fill ? "100%" : { xs: 200, md: 240 },
        minHeight: fill ? { xs: 200, md: 220 } : undefined,
        borderRadius: radii.lg,
        border: `1px solid ${BORDER}`,
        overflow: "hidden",
        bgcolor: "var(--paper-100)",
        backgroundImage: `
          linear-gradient(color-mix(in srgb, var(--line) 70%, transparent) 1px, transparent 1px),
          linear-gradient(90deg, color-mix(in srgb, var(--line) 70%, transparent) 1px, transparent 1px)
        `,
        backgroundSize: "28px 28px",
      }}>
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          inset: 0,
          background:
            "radial-gradient(circle at 55% 42%, color-mix(in srgb, var(--yellow-500) 18%, transparent) 0%, transparent 55%)",
        }}
      />
      <Box
        aria-hidden
        sx={{
          position: "absolute",
          top: "38%",
          left: "52%",
          transform: "translate(-50%, -100%)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
        }}>
        <Box
          sx={{
            width: 18,
            height: 18,
            borderRadius: "50% 50% 50% 0",
            bgcolor: YELLOW,
            border: `2px solid ${INK}`,
            transform: "rotate(-45deg)",
            boxShadow: softShadow,
          }}
        />
        <Box
          sx={{
            mt: 0.75,
            px: 1.25,
            py: 0.5,
            borderRadius: radii.pill,
            bgcolor: WHITE,
            border: `1px solid ${BORDER}`,
            boxShadow: softShadow,
          }}>
          <Typography sx={{ color: INK, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>
            {label}
          </Typography>
        </Box>
      </Box>
    </Box>
  );
}
