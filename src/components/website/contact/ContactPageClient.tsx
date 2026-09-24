"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import { useTranslations } from "next-intl";
import { Section } from "@/components/website/ds";
import { FullWidthLayout } from "@/components/website/layout";
import { CONTACT_INFO } from "@/lib/contact-info";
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
      value: `${t("hoursDays")}\n${t("hoursTime")}`,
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
      <FullWidthLayout sx={{ bgcolor: SOFT, py: { xs: 6, md: 9 } }}>
        <Section>
          <Box ref={infoView.ref}>
            <Grid container spacing={{ xs: 5, md: 7 }} alignItems="stretch">
              <Grid size={{ xs: 12, md: 5 }} sx={{ ...animate(infoView.inView, reduced, 0) }}>
                <Typography
                  component="h2"
                  sx={{
                    color: INK,
                    fontWeight: 800,
                    fontSize: { xs: 26, md: 32 },
                    lineHeight: 1.3,
                    mb: 2,
                  }}>
                  {t("mainTitle")}
                </Typography>
                <Typography
                  sx={{
                    color: MUTED,
                    fontSize: 15,
                    lineHeight: 1.9,
                    mb: 4,
                    maxWidth: 420,
                    whiteSpace: "pre-line",
                  }}>
                  {t("mainBody")}
                </Typography>

                <Box sx={{ display: "grid", gap: 2.75 }}>
                  {detailItems.map((item) => (
                    <Box key={item.label}>
                      <Typography
                        sx={{
                          color: MUTED,
                          fontSize: 12,
                          fontWeight: 700,
                          letterSpacing: "0.04em",
                          textTransform: "uppercase",
                          mb: 0.5,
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
                            fontSize: 15,
                            textDecoration: "none",
                            borderBottom: `1px solid transparent`,
                            transition: "border-color 0.2s ease",
                            whiteSpace: "pre-line",
                            "&:hover": { borderBottomColor: YELLOW },
                          }}>
                          {item.value}
                        </Typography>
                      ) : (
                        <Typography
                          sx={{
                            color: INK,
                            fontWeight: 700,
                            fontSize: 15,
                            whiteSpace: "pre-line",
                            lineHeight: 1.7,
                          }}>
                          {item.value}
                        </Typography>
                      )}
                    </Box>
                  ))}
                </Box>
              </Grid>

              <Grid size={{ xs: 12, md: 7 }} sx={{ ...animate(infoView.inView, reduced, 100) }}>
                <Box sx={{ height: "100%", display: "flex", flexDirection: "column", gap: 2 }}>
                  <Box>
                    <Typography
                      component="h2"
                      sx={{ color: INK, fontWeight: 800, fontSize: { xs: 22, md: 26 }, mb: 0.75 }}>
                      {t("locationTitle")}
                    </Typography>
                    <Typography sx={{ color: MUTED, fontSize: 14, lineHeight: 1.7 }}>
                      {t("locationSubtitle")}
                    </Typography>
                  </Box>
                  <Box sx={{ flex: 1, minHeight: { xs: 260, md: 0 } }}>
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

function MapPlaceholder({ label, fill = false }: { label: string; fill?: boolean }) {
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: "relative",
        height: fill ? "100%" : { xs: 260, md: 320 },
        minHeight: fill ? { xs: 260, md: 320 } : undefined,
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
