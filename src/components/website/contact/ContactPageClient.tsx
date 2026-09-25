"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Grid from "@mui/material/Grid";
import InstagramIcon from "@mui/icons-material/Instagram";
import TelegramIcon from "@mui/icons-material/Telegram";
import WhatsAppIcon from "@mui/icons-material/WhatsApp";
import MailOutlineIcon from "@mui/icons-material/MailOutline";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import type { SvgIconComponent } from "@mui/icons-material";
import { useTranslations } from "next-intl";
import Image from "next/image";
import { Section, SocialIconButton } from "@/components/website/ds";
import { FullWidthLayout } from "@/components/website/layout";
import { CONTACT_INFO, CONTACT_SOCIAL_LINKS } from "@/lib/contact-info";
import { useInView } from "@/hooks/useInView";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
import { animate } from "@/components/website/homepage/animations";
import { BORDER, INK, MUTED, radii, softShadow, SOFT, WHITE, YELLOW } from "@/components/website/GerdaloUI";
import ContactForm from "./ContactForm";

type SocialId = (typeof CONTACT_SOCIAL_LINKS)[number]["id"];

type DetailItem = {
  label: string;
  value: string;
  href: string | null;
  Icon: SvgIconComponent;
};

const detailValueSx = {
  color: INK,
  fontWeight: 700,
  fontSize: 13.5,
  lineHeight: 1.55,
  width: "fit-content",
  mx: { xs: "auto", md: 0 },
  justifySelf: { xs: "center", md: "start" },
} as const;

export default function ContactPageClient() {
  const t = useTranslations("common.website.contact");
  const reduced = useReducedMotion();

  const heroView = useInView(0.12, true);
  const infoView = useInView(0.1, true);
  const formView = useInView(0.1, true);

  const detailItems: DetailItem[] = [
    {
      label: t("details.email"),
      value: CONTACT_INFO.email,
      href: CONTACT_INFO.emailHref,
      Icon: MailOutlineIcon,
    },
    {
      label: t("details.phone"),
      value: CONTACT_INFO.phone,
      href: CONTACT_INFO.phoneHref,
      Icon: PhoneOutlinedIcon,
    },
    {
      label: t("details.address"),
      value: t("addressCity"),
      href: null,
      Icon: LocationOnOutlinedIcon,
    },
    {
      label: t("details.hours"),
      value: t("hoursValue"),
      href: null,
      Icon: AccessTimeOutlinedIcon,
    },
  ];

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
      <FullWidthLayout
        sx={{
          position: "relative",
          overflow: "clip",
          isolation: "isolate",
          bgcolor: SOFT,
        }}>
        <HeroDecor />

        <Section
          component="header"
          sx={{
            position: "relative",
            zIndex: 1,
            py: { xs: 1.5, sm: 2, md: 2.5 },
            overflow: "hidden",
          }}>
          <Box
            ref={heroView.ref}
            sx={{
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              justifyContent: { xs: "flex-start", md: "space-between" },
              columnGap: { xs: 1, sm: 2, md: 3, lg: 4 },
              maxWidth: 1080,
              mx: "auto",
              width: "100%",
              minWidth: 0,
            }}>
            <Box
              sx={{
                flex: { xs: "1 1 0", md: "1 1 auto" },
                minWidth: 0,
                textAlign: "start",
                display: "flex",
                flexDirection: "column",
                alignItems: "flex-start",
                ...animate(heroView.inView, reduced, 0),
              }}>
              <Box
                component="p"
                sx={{
                  m: 0,
                  mb: { xs: 0.75, md: 1 },
                  display: "inline-flex",
                  alignItems: "center",
                  px: { xs: 1.1, md: 1.35 },
                  py: { xs: 0.35, md: 0.45 },
                  borderRadius: radii.pill,
                  bgcolor: "var(--yellow-100)",
                  color: "var(--yellow-700)",
                  fontSize: { xs: 10.5, md: 11.5 },
                  fontWeight: 600,
                  lineHeight: 1.35,
                  border: "1px solid color-mix(in srgb, var(--yellow-500) 28%, transparent)",
                }}>
                {t("heroLabel")}
              </Box>

              <Typography
                component="h1"
                sx={{
                  color: INK,
                  fontWeight: 800,
                  fontSize: { xs: 20, sm: 26, md: 34, lg: 38 },
                  lineHeight: { xs: 1.35, md: 1.25 },
                  letterSpacing: "-0.01em",
                  mb: { xs: 0.75, md: 1 },
                  maxWidth: { xs: "100%", md: 440 },
                  ...animate(heroView.inView, reduced, 80),
                }}>
                {t("pageTitle")}
              </Typography>

              <Typography
                sx={{
                  color: MUTED,
                  fontSize: { xs: 12, sm: 13, md: 14.5 },
                  lineHeight: { xs: 1.65, md: 1.7 },
                  maxWidth: { xs: "100%", md: 420 },
                  whiteSpace: "pre-line",
                  ...animate(heroView.inView, reduced, 150),
                }}>
                {t("pageDescription")}
              </Typography>
            </Box>

            <Box
              sx={{
                flex: "0 0 auto",
                position: "relative",
                width: { xs: 100, sm: 140, md: 210, lg: 230 },
                height: { xs: 100, sm: 140, md: 210, lg: 230 },
                marginInlineEnd: { xs: "-20px", sm: 0 },
                ...animate(heroView.inView, reduced, 120),
              }}>
              <Image
                src="/images/contact_us/yellow-envelope-chat-icon.webp"
                alt={t("heroImageAlt")}
                fill
                sizes="(max-width: 600px) 100px, (max-width: 900px) 140px, 230px"
                priority
                style={{ objectFit: "contain" }}
              />
            </Box>
          </Box>
        </Section>
      </FullWidthLayout>

      <FullWidthLayout sx={{ bgcolor: WHITE, py: { xs: 2.5, md: 3 } }}>
        <Section>
          <Box ref={infoView.ref}>
            <Grid container spacing={{ xs: 2, md: 3 }} alignItems="stretch">
              <Grid
                size={{ xs: 12, md: 5 }}
                sx={{
                  ...animate(infoView.inView, reduced, 0),
                  border: {
                    xs: `1px solid ${BORDER}`,
                    md: "none",
                  },
                  p: "18px",
                  borderRadius: radii.lg,
                  boxShadow: {
                    xs: "0 2px 14px rgba(0, 0, 0, 0.14)",
                    md: "none",
                  },
                  textAlign: { xs: "center", md: "start" },
                }}>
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
                    mx: { xs: "auto", md: 0 },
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
                    alignItems: "center",
                    width: "100%",
                    maxWidth: "100%",
                    mx: { xs: "auto", md: 0 },
                  }}>
                  {detailItems.map((item) => (
                    <React.Fragment key={item.label}>
                      <Box sx={{ display: "flex", alignItems: "center", gap: 0.5 }}>
                        <DetailIconCircle Icon={item.Icon} />
                        <Typography
                          sx={{
                            color: MUTED,
                            fontSize: 11,
                            fontWeight: 500,
                            letterSpacing: "0.04em",
                            textTransform: "uppercase",
                            lineHeight: 1.55,
                          }}>
                          {item.label}
                        </Typography>
                      </Box>
                      <DetailValue item={item} />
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
                      gridColumn: { xs: "1 / -1", md: "auto" },
                      textAlign: { xs: "center", md: "start" },
                      justifySelf: { xs: "center", md: "stretch" },
                    }}>
                    {t("details.social")}
                  </Typography>
                  <Box
                    sx={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: 1,
                      alignItems: "center",
                      justifyContent: { xs: "center", md: "flex-start" },
                      gridColumn: { xs: "1 / -1", md: "auto" },
                    }}>
                    {CONTACT_SOCIAL_LINKS.map((item) => (
                      <SocialIconButton key={item.id} href={item.href} label={t(`social.${item.labelKey}`)}>
                        <SocialChannelIcon id={item.id} />
                      </SocialIconButton>
                    ))}
                  </Box>
                </Box>
              </Grid>

              <Grid
                size={{ xs: 12, md: 7 }}
                sx={{
                  ...animate(infoView.inView, reduced, 100),
                  border: "1px solid",
                  borderColor: BORDER,
                  p: "18px",
                  borderRadius: radii.lg,
                }}>
                <Box sx={{ height: "100%", display: "flex", flexDirection: "column", gap: 2 }}>
                  <Box>
                    <Typography component="h2" sx={{ color: INK, fontWeight: 800, fontSize: { xs: 18, md: 20 }, mb: 0.5 }}>
                      {t("locationTitle")}
                    </Typography>
                    <Typography sx={{ color: MUTED, fontSize: 13, lineHeight: 1.6 }}>{t("locationSubtitle")}</Typography>
                  </Box>
                  <Box sx={{ flex: 1, minHeight: { xs: 170, md: 190 } }}>
                    <MapPlaceholder label={t("mapLabel")} />
                  </Box>
                </Box>
              </Grid>
            </Grid>
          </Box>
        </Section>
      </FullWidthLayout>

      <Section sx={{ py: { xs: 2.5, md: 3.5 } }}>
        <Box ref={formView.ref} sx={{ maxWidth: 1120, mx: "auto", ...animate(formView.inView, reduced, 0) }}>
          <ContactForm />
        </Box>
      </Section>
    </Box>
  );
}

function DetailValue({ item }: { item: DetailItem }) {
  if (item.href) {
    return (
      <Typography
        component="a"
        href={item.href}
        dir="ltr"
        sx={{
          ...detailValueSx,
          textDecoration: "none",
          borderBottom: "1px solid transparent",
          transition: "border-color 0.2s ease",
          "&:hover": { borderBottomColor: YELLOW },
        }}>
        {item.value}
      </Typography>
    );
  }

  return (
    <Typography sx={{ ...detailValueSx, whiteSpace: "pre-line" }}>{item.value}</Typography>
  );
}

function DetailIconCircle({ Icon }: { Icon: SvgIconComponent }) {
  return (
    <Box
      aria-hidden
      sx={{
        width: 36,
        height: 36,
        flexShrink: 0,
        borderRadius: "50%",
        bgcolor: "var(--yellow-100)",
        display: "grid",
        placeItems: "center",
        color: INK,
      }}>
      <Icon sx={{ fontSize: 17 }} />
    </Box>
  );
}

function SocialChannelIcon({ id }: { id: SocialId }) {
  switch (id) {
    case "telegram":
      return <TelegramIcon />;
    case "whatsapp":
      return <WhatsAppIcon />;
    case "instagram":
      return <InstagramIcon />;
    case "bale":
      return (
        <Box component="svg" viewBox="0 0 24 24" aria-hidden sx={{ width: 20, height: 20, display: "block" }}>
          <path
            fill="currentColor"
            d="M12 2.5c-5.2 0-9.5 3.9-9.5 8.7 0 2.7 1.3 5.1 3.4 6.7v3.1c0 .4.5.7.8.4l3.2-2.2c.7.2 1.4.3 2.1.3 5.2 0 9.5-3.9 9.5-8.7S17.2 2.5 12 2.5zm-3.2 7.4h6.4c.4 0 .7.3.7.7s-.3.7-.7.7H8.8c-.4 0-.7-.3-.7-.7s.3-.7.7-.7zm0 3.2h4.4c.4 0 .7.3.7.7s-.3.7-.7.7H8.8c-.4 0-.7-.3-.7-.7s.3-.7.7-.7z"
          />
        </Box>
      );
    default:
      return null;
  }
}

function HeroDecor() {
  return (
    <Box
      aria-hidden
      sx={{
        position: "absolute",
        inset: 0,
        pointerEvents: "none",
        overflow: "hidden",
      }}>
      <Box
        sx={{
          position: "absolute",
          top: "58%",
          insetInlineEnd: { xs: "-22%", md: "-6%" },
          width: { xs: 160, md: 280 },
          height: { xs: 160, md: 280 },
          borderRadius: "46% 54% 62% 38% / 42% 48% 52% 58%",
          bgcolor: "color-mix(in srgb, var(--yellow-500) 10%, transparent)",
          filter: "blur(15px)",
        }}
      />
      <Box
        sx={{
          position: "absolute",
          top: { xs: "-8%", md: "-12%" },
          insetInlineStart: { xs: "-24%", md: "-8%" },
          width: { xs: 140, md: 240 },
          height: { xs: 120, md: 200 },
          borderRadius: "58% 42% 48% 52% / 52% 38% 62% 48%",
          bgcolor: "color-mix(in srgb, var(--yellow-400) 12%, transparent)",
        }}
      />
      <Box
        sx={{
          position: "absolute",
          top: { xs: "-8%", md: "-12%" },
          insetInlineStart: { xs: "-24%", md: "-8%" },
          width: { xs: 130, md: 200 },
          height: { xs: 110, md: 180 },
          borderRadius: "58% 42% 48% 52% / 52% 38% 62% 48%",
          bgcolor: "color-mix(in srgb, var(--yellow-400) 12%, transparent)",
        }}
      />
    </Box>
  );
}

function MapPlaceholder({ label }: { label: string }) {
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        position: "relative",
        height: "100%",
        minHeight: { xs: 200, md: 220 },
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
          <Typography sx={{ color: INK, fontWeight: 700, fontSize: 12, whiteSpace: "nowrap" }}>{label}</Typography>
        </Box>
      </Box>
    </Box>
  );
}
