"use client";

import { useState } from "react";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import TelegramIcon from "@mui/icons-material/Telegram";
import CreateOutlinedIcon from "@mui/icons-material/CreateOutlined";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Container from "@mui/material/Container";
import Grid from "@mui/material/Grid";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { useTranslations } from "next-intl";
import { CONTACT_INFO } from "@/lib/contact-info";
import { Section, SparkleDecor } from "@/components/website/ds";
import {
  BORDER,
  INK,
  MUTED,
  primaryButtonSx,
  radii,
  SOFT,
  WHITE,
  yellowUnderlineSx,
  YELLOW,
} from "@/components/website/GerdaloUI";

const ABOUT_IMAGE = "/images/about.png";
const EXPAND_ACCENT = "#9B8EC4";
const COLLAPSED_HEIGHT = 140;

export default function AboutPageClient() {
  const t = useTranslations("common.website.about");
  const [expanded, setExpanded] = useState(false);

  return (
    <Box
      sx={{
        bgcolor: WHITE,
        color: INK,
        overflowX: "hidden",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      <Section sx={{ py: { xs: 5, md: 9 } }}>
        <Grid container spacing={{ xs: 4, md: 8 }} alignItems="flex-start">
          <Grid size={{ xs: 12, md: 6 }} sx={{ order: { xs: 2, md: 1 }, pt: { md: 4 } }}>
            <Stack direction="row" alignItems="center" spacing={2.5} sx={{ mb: 4 }}>
              <Typography sx={{ color: INK, fontWeight: 700, fontSize: 14, flexShrink: 0 }}>
                {t("eyebrow")}
              </Typography>
              <Box sx={{ flex: 1, height: "1px", bgcolor: BORDER }} />
            </Stack>
            <Typography
              component="h1"
              sx={{
                color: INK,
                fontWeight: 800,
                fontSize: { xs: 32, sm: 40, md: 48 },
                lineHeight: 1.4,
                mb: 4,
                maxWidth: 420,
              }}>
              {t("title")}
            </Typography>

            <Box sx={{ maxWidth: 480 }}>
              <Box sx={{ position: "relative" }}>
                <Box
                  sx={{
                    maxHeight: expanded ? "none" : COLLAPSED_HEIGHT,
                    overflow: "hidden",
                  }}>
                  <Typography
                    sx={{
                      color: MUTED,
                      fontSize: 15,
                      lineHeight: 2.15,
                      whiteSpace: "pre-line",
                    }}>
                    {t("body")}
                  </Typography>

                  {expanded && (
                    <Box sx={{ mt: 4 }}>
                      <Typography
                        component="h2"
                        sx={{
                          color: INK,
                          fontWeight: 800,
                          fontSize: { xs: 18, md: 20 },
                          lineHeight: 1.5,
                          mb: 2,
                        }}>
                        {t("topicsTitle")}
                      </Typography>
                      <Typography
                        sx={{
                          color: MUTED,
                          fontSize: 15,
                          lineHeight: 2.15,
                          whiteSpace: "pre-line",
                          mb: 4,
                        }}>
                        {t("topicsBody")}
                      </Typography>

                      <Typography
                        component="h2"
                        sx={{
                          color: INK,
                          fontWeight: 800,
                          fontSize: { xs: 18, md: 20 },
                          lineHeight: 1.5,
                          mb: 2,
                        }}>
                        {t("whyTitle")}
                      </Typography>
                      <Typography
                        sx={{
                          color: MUTED,
                          fontSize: 15,
                          lineHeight: 2.15,
                          whiteSpace: "pre-line",
                          mb: 4,
                        }}>
                        {t("whyBody")}
                      </Typography>

                      <Typography
                        sx={{
                          color: MUTED,
                          fontSize: 15,
                          lineHeight: 2.15,
                          whiteSpace: "pre-line",
                        }}>
                        {t("closing")}
                      </Typography>
                    </Box>
                  )}
                </Box>

                {!expanded && (
                  <Box
                    sx={{
                      position: "absolute",
                      left: 0,
                      right: 0,
                      bottom: 0,
                      height: 72,
                      background: `linear-gradient(180deg, rgba(255,255,255,0) 0%, ${WHITE} 78%)`,
                      pointerEvents: "none",
                    }}
                  />
                )}
              </Box>

              <Box
                component="button"
                type="button"
                onClick={() => setExpanded((v) => !v)}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  gap: 0.5,
                  width: "100%",
                  mt: 1.5,
                  p: 0,
                  border: "none",
                  background: "none",
                  cursor: "pointer",
                  color: EXPAND_ACCENT,
                  fontFamily: "inherit",
                  fontWeight: 700,
                  fontSize: 14,
                  "&:hover": { opacity: 0.85 },
                }}>
                {expanded ? t("showLess") : t("showMore")}
                <ExpandMoreIcon
                  sx={{
                    fontSize: 18,
                    transition: "transform 0.2s",
                    transform: expanded ? "rotate(180deg)" : "none",
                  }}
                />
              </Box>
            </Box>
          </Grid>

          <Grid size={{ xs: 12, md: 6 }} sx={{ order: { xs: 1, md: 2 } }}>
            <Box sx={{ position: "relative" }}>
              <SparkleDecor
                color={YELLOW}
                sx={{ position: "absolute", top: 34, insetInlineEnd: -26, display: { xs: "none", md: "block" } }}
              />
              <SparkleDecor
                size={13}
                sx={{ position: "absolute", top: 96, insetInlineEnd: -20, display: { xs: "none", md: "block" } }}
              />
              <SparkleDecor
                size={14}
                sx={{ position: "absolute", bottom: 120, insetInlineStart: -24, display: { xs: "none", md: "block" } }}
              />
              <SparkleDecor
                color={YELLOW}
                size={12}
                sx={{ position: "absolute", bottom: 64, insetInlineStart: -18, display: { xs: "none", md: "block" } }}
              />
              <Box
                component="img"
                src={ABOUT_IMAGE}
                alt={t("imageAlt")}
                sx={{
                  width: "100%",
                  height: { xs: 380, md: 560 },
                  objectFit: "cover",
                  borderRadius: radii.md,
                  display: "block",
                }}
              />
            </Box>
          </Grid>
        </Grid>
      </Section>

      <Box sx={{ bgcolor: SOFT, py: { xs: 6, md: 8 }, textAlign: "center" }}>
        <Container maxWidth={false} sx={{ maxWidth: 560, px: 2.5 }}>
          <Box
            sx={{
              width: 68,
              height: 68,
              borderRadius: "50%",
              border: `1px solid ${BORDER}`,
              bgcolor: WHITE,
              display: "grid",
              placeItems: "center",
              mx: "auto",
              mb: 3,
              position: "relative",
              transform: "rotate(-8deg)",
            }}>
            <CreateOutlinedIcon sx={{ color: INK, fontSize: 28 }} />
            <Box
              sx={{
                position: "absolute",
                bottom: 4,
                insetInlineEnd: 2,
                width: 10,
                height: 10,
                borderRadius: "50%",
                bgcolor: YELLOW,
              }}
            />
          </Box>
          <Typography component="h2" sx={{ color: INK, fontWeight: 800, fontSize: { xs: 22, md: 26 }, mb: 2 }}>
            {t("ctaTitle")}
          </Typography>
          <Typography sx={{ color: MUTED, fontSize: 15, lineHeight: 2, mb: 2.5, whiteSpace: "pre-line" }}>
            {t("ctaDescription")}
          </Typography>
          {t("ctaHighlight") ? (
            <Typography sx={{ ...yellowUnderlineSx, color: INK, fontWeight: 700, fontSize: 15, mb: 4 }}>
              {t("ctaHighlight")}
            </Typography>
          ) : (
            <Box sx={{ mb: 4 }} />
          )}
          <Box>
            <Button
              component="a"
              href={CONTACT_INFO.telegramHref}
              target="_blank"
              rel="noopener noreferrer"
              startIcon={
                <Box
                  sx={{
                    width: 34,
                    height: 34,
                    borderRadius: "50%",
                    bgcolor: YELLOW,
                    display: "grid",
                    placeItems: "center",
                    flexShrink: 0,
                  }}>
                  <TelegramIcon sx={{ fontSize: 18, color: "#2C1F05" }} />
                </Box>
              }
              sx={{ ...primaryButtonSx, px: 3, py: 1, gap: 1.5 }}>
              {t("telegramCta")}
            </Button>
          </Box>
        </Container>
      </Box>
    </Box>
  );
}
