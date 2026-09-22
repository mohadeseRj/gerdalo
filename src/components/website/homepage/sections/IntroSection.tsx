"use client";

import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import Box from "@mui/material/Box";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { PostageStampDecor, RoundStampBadge, Section, SurfaceCard, TapeDecor } from "@/components/website/ds";
import { INK, MUTED, radii, softShadow, YELLOW } from "@/components/website/GerdaloUI";

const INTRO_IMAGE = "/images/homepage/story.png";

export default function IntroSection() {
  const t = useTranslations("common.website.home");

  return (
    <Section sx={{ mt: { xs: -5, md: -8 }, position: "relative", zIndex: 2 }}>
      <SurfaceCard
        sx={{
          position: "relative",
          borderRadius: radii.xl,
          boxShadow: softShadow,
          px: { xs: 3, md: 5 },
          py: { xs: 3.5, md: 5 },
        }}>
        <PostageStampDecor
          sx={{ position: "absolute", top: 20, insetInlineStart: 24, display: { xs: "none", sm: "block" } }}
        />

        <Grid container spacing={{ xs: 3.5, md: 6 }} alignItems="center">
          <Grid size={{ xs: 12, md: 6 }} sx={{ order: { xs: 2, md: 1 } }}>
            <Typography
              component="h2"
              sx={{
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 21, md: 26 },
                mb: 2,
                lineHeight: 1.5,
                mt: { md: 3 },
              }}>
              {t("intro.title")}
            </Typography>
            <Typography
              sx={{ color: MUTED, fontSize: 14.5, lineHeight: 2.1, whiteSpace: "pre-line", mb: 3 }}>
              {t("intro.body")}
            </Typography>
            <Stack
              component={Link}
              href={PageUrls.Website.About}
              direction="row"
              spacing={1}
              alignItems="center"
              sx={{
                color: INK,
                fontWeight: 700,
                textDecoration: "none",
                width: "fit-content",
                "&:hover": { color: YELLOW },
              }}>
              <Typography component="span" sx={{ fontWeight: 700, fontSize: 14 }}>
                {t("intro.aboutLink")}
              </Typography>
              <ArrowForwardIcon
                sx={{ fontSize: 18, transform: (theme) => (theme.direction === "rtl" ? "scaleX(-1)" : "none") }}
              />
            </Stack>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }} sx={{ order: { xs: 1, md: 2 } }}>
            <Box sx={{ position: "relative" }}>
              <TapeDecor
                sx={{
                  position: "absolute",
                  top: -14,
                  insetInlineStart: "18%",
                  zIndex: 2,
                }}
              />
              <Box
                component="img"
                src={INTRO_IMAGE}
                alt={t("introImageAlt")}
                sx={{
                  width: "100%",
                  height: { xs: 240, md: 320 },
                  objectFit: "cover",
                  borderRadius: radii.md,
                  display: "block",
                }}
              />
              <RoundStampBadge
                sx={{
                  position: "absolute",
                  bottom: -16,
                  insetInlineEnd: -10,
                  zIndex: 2,
                }}
              />
            </Box>
          </Grid>
        </Grid>
      </SurfaceCard>
    </Section>
  );
}
