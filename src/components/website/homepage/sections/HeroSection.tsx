"use client";

import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Section } from "@/components/website/ds";
import { radii, WHITE, YELLOW } from "@/components/website/GerdaloUI";

const HERO_IMAGE = "/images/homepage/hero.png";

export default function HeroSection() {
  const t = useTranslations("common.website.home");

  return (
    <Box
      component="section"
      sx={{
        position: "relative",
        minHeight: { xs: "72svh", sm: 560, md: 580 },
        display: "flex",
        flexDirection: "column",
        justifyContent: "flex-end",
        overflow: "hidden",
      }}>
      <Box
        component="img"
        src={HERO_IMAGE}
        alt={t("heroImageAlt")}
        sx={{
          position: "absolute",
          inset: 0,
          width: "100% !important",
          height: "100% !important",
          maxWidth: "none !important",
          objectFit: "cover",
          objectPosition: { xs: "center 28%", md: "center center" },
        }}
      />
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          background: {
            xs: "linear-gradient(180deg, rgba(12,9,5,0.2) 0%, rgba(12,9,5,0.15) 32%, rgba(12,9,5,0.72) 58%, rgba(12,9,5,0.94) 78%, rgba(12,9,5,0.98) 100%)",
            md: "linear-gradient(180deg, rgba(22,17,10,0.5) 0%, rgba(22,17,10,0.3) 40%, rgba(15,11,6,0.88) 100%)",
          },
        }}
      />
      <Section
        component="div"
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          pt: { xs: 0, md: 10 },
          pb: { xs: 0, md: 13 },
        }}>
        <Box
          sx={{
            px: { xs: 0.25, md: 0 },
            pt: { xs: 3.5, md: 0 },
            pb: { xs: 11, md: 0 },
            mt: { xs: "auto", md: 0 },
          }}>
          <Box
            sx={{
              display: "inline-block",
              bgcolor: YELLOW,
              color: "#2C1F05",
              fontWeight: 800,
              fontSize: 12,
              lineHeight: 1,
              px: 1.4,
              py: 0.9,
              borderRadius: radii.sm,
              mb: { xs: 2, md: 2.5 },
            }}>
            {t("hero.badge")}
          </Box>
          <Typography
            component="h1"
            sx={{
              color: "white !important",
              fontWeight: 800,
              fontSize: { xs: 28, sm: 36, md: 44 },
              lineHeight: { xs: 1.7, sm: 1.55, md: 1.35 },
              letterSpacing: { xs: "-0.01em", md: 0 },
              maxWidth: 560,
              mb: { xs: 2, md: 2.5 },
              textAlign: "start",
              textShadow: { xs: "0 2px 24px rgba(0,0,0,0.55)", md: "none" },
              "&&": { color: WHITE },
            }}>
            {t("hero.title")}
          </Typography>
          <Typography
            sx={{
              color: "rgba(255,255,255,0.9)",
              fontSize: { xs: 14.5, md: 15.5 },
              lineHeight: { xs: 2, md: 2 },
              maxWidth: 470,
              textAlign: "start",
              "&&": { color: "rgba(255,255,255,0.9)" },
            }}>
            {t("hero.description")}
          </Typography>
        </Box>
      </Section>
    </Box>
  );
}
