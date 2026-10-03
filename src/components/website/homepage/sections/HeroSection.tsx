"use client";

import { useEffect, useState } from "react";
import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import SentimentSatisfiedAltRoundedIcon from "@mui/icons-material/SentimentSatisfiedAltRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { Section } from "@/components/website/ds";
import { fadeIn, floatSubtle, shimmer } from "@/components/website/homepage/animations";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
import {
  INK,
  MUTED,
  primaryButtonSx,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

const HERO_SLIDES = [
  "/images/homepage/sunflower-collection-in-golden-light.webp",
  "/images/homepage/modern-abstract-desk-accessories.webp",
  "/images/homepage/kawaii-pastel-celestial-stationery-set.webp",
  "/images/homepage/stay-simple-drinkware-collection.webp",
  "/images/homepage/retro-smiley-accessories-display.webp",
  "/images/homepage/celestial-dreams-home-decor-collection.webp",
] as const;

const SLIDE_MS = 4500;
const FADE_MS = 900;

const fadeInSx = (delay = 0) => ({
  animation: `${fadeIn} 0.9s ease ${delay}ms both`,
  "@media (prefers-reduced-motion: reduce)": { animation: "none" },
});

function SparkBurst({ size = 22 }: { size?: number }) {
  return (
    <Box
      aria-hidden
      component="svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      sx={{
        color: YELLOW,
        flexShrink: 0,
        animation: `${shimmer} 2.8s ease-in-out infinite`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
      }}>
      <path
        d="M12 2v20M2 12h20M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </Box>
  );
}

function BrushUnderline() {
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="0 0 160 18"
      preserveAspectRatio="none"
      sx={{
        position: "absolute",
        left: "-1%",
        right: "-1%",
        bottom: "-0.08em",
        width: "102%",
        height: "0.38em",
        color: YELLOW,
        zIndex: -1,
        pointerEvents: "none",
        opacity: 0.95,
      }}>
      <path
        d="M6 11.5c18-3.2 36-4.6 54-4.2 22 .5 42 2.8 64 2.2 12-.4 24-1.6 30-2.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="7.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10 10.8c16-2.4 34-3.5 52-3.1 20 .4 39 2.2 58 1.7 10-.3 20-1.2 28-2"
        fill="none"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.35"
      />
    </Box>
  );
}

export default function HeroSection() {
  const t = useTranslations("common.website.home");
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const slideCount = HERO_SLIDES.length;

  const goTo = (next: number) => {
    setActive(((next % slideCount) + slideCount) % slideCount);
  };

  useEffect(() => {
    if (reducedMotion) return;
    const id = window.setInterval(() => {
      setActive((i) => (i + 1) % slideCount);
    }, SLIDE_MS);
    return () => window.clearInterval(id);
  }, [reducedMotion, active, slideCount]);

  return (
    <Section
      sx={{
        pt: { xs: 2.5, sm: 3.5, md: 5 },
        pb: { xs: 5, md: 8 },
      }}>
      <Box
        sx={{
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: { xs: "stretch", md: "center" },
          justifyContent: "space-between",
          gap: { xs: 3, sm: 4, md: 4.5, lg: 5.5 },
        }}>
        <Box
          sx={{
            flex: { md: "1 1 42%" },
            minWidth: 0,
            maxWidth: { md: 460 },
            display: "flex",
            flexDirection: "column",
            ...fadeInSx(0),
          }}>
          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 1.1,
              mb: { xs: 1.25, md: 1.75 },
              alignSelf: "flex-start",
            }}>
            <Box
              aria-hidden
              sx={{
                width: 24,
                height: 2,
                borderRadius: radii.pill,
                bgcolor: "var(--yellow-600)",
                flexShrink: 0,
              }}
            />
            <Typography
              component="p"
              sx={{
                m: 0,
                color: MUTED,
                fontWeight: 500,
                fontSize: { xs: 12.5, md: 13.5 },
                lineHeight: 1.5,
              }}>
              {t("hero.eyebrow")}
            </Typography>
          </Box>

          <Typography
            component="h1"
            sx={{
              m: 0,
              color: INK,
              fontWeight: 800,
              fontSize: { xs: 28, sm: 34, md: 40, lg: 44 },
              lineHeight: 1.25,
              letterSpacing: "-0.02em",
            }}>
            <Box component="span" sx={{ display: "block" }}>
              {t("hero.titleLine1")}
            </Box>
            <Box component="span" sx={{ display: "block" }}>
              {t("hero.titleLine2")}
            </Box>
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1.1,
                mt: 0.35,
              }}>
              <Box
                component="span"
                sx={{
                  position: "relative",
                  display: "inline-block",
                  zIndex: 0,
                  pb: "0.18em",
                }}>
                {t("hero.titleAccent")}
                <BrushUnderline />
              </Box>
              <SparkBurst size={20} />
            </Box>
          </Typography>

          <Typography
            sx={{
              mt: { xs: 1.5, md: 2 },
              mb: 0,
              maxWidth: 380,
              color: "var(--ink-700)",
              fontSize: { xs: 13.5, md: 14.5 },
              lineHeight: 1.8,
              fontWeight: 400,
            }}>
            {t("hero.description")}
          </Typography>

          <Box
            sx={{
              display: "flex",
              flexDirection: "row",
              flexWrap: "wrap",
              alignItems: "center",
              gap: { xs: 1.75, md: 2 },
              mt: { xs: 2.5, md: 3 },
            }}>
            <Button
              component={Link}
              href={PageUrls.Website.Products}
              sx={{
                ...primaryButtonSx,
                minHeight: { xs: 42, md: 46 },
                px: { xs: 2.25, md: 2.75 },
                py: 0,
                fontSize: { xs: 13.5, md: 14.5 },
                lineHeight: 1,
                borderRadius: radii.md,
              }}>
              {t("hero.primaryCta")}
            </Button>
            <Typography
              component={Link}
              href={PageUrls.Website.Collections}
              sx={{
                color: INK,
                fontWeight: 600,
                fontSize: { xs: 13.5, md: 14.5 },
                textDecoration: "underline",
                textUnderlineOffset: "0.28em",
                textDecorationThickness: "1.5px",
                "&:hover": { color: "var(--ink-700)" },
              }}>
              {t("hero.secondaryCta")}
            </Typography>
          </Box>

          <Box
            sx={{
              display: "inline-flex",
              alignItems: "center",
              gap: 0.75,
              mt: { xs: 3, md: 4 },
              color: MUTED,
            }}>
            <SentimentSatisfiedAltRoundedIcon sx={{ fontSize: 16, color: "var(--yellow-600)" }} />
            <Typography
              component="span"
              sx={{
                fontWeight: 500,
                fontSize: { xs: 12, md: 13 },
                lineHeight: 1.4,
                color: MUTED,
              }}>
              {t("hero.footerNote")}
            </Typography>
          </Box>
        </Box>

        <Box
          sx={{
            position: "relative",
            flex: { md: "1 1 50%" },
            width: { xs: "100%", md: "50%" },
            maxWidth: { md: 560 },
            minWidth: 0,
            ...fadeInSx(120),
          }}>
          <Box
            sx={{
              position: "relative",
              aspectRatio: "4 / 3",
              borderRadius: { xs: "calc(var(--radius-lg) * 1.5)", md: "calc(var(--radius-lg) * 2)" },
              overflow: "hidden",
              bgcolor: "var(--yellow-600)",
              lineHeight: 0,
              boxShadow: softShadow,
            }}>
            {HERO_SLIDES.map((src, i) => (
              <Image
                key={src}
                src={src}
                alt={i === active ? t("heroImageAlt") : ""}
                fill
                priority={i === 0}
                sizes="(max-width: 900px) 100vw, 52vw"
                aria-hidden={i !== active}
                style={{
                  objectFit: "cover",
                  objectPosition: "center",
                  opacity: i === active ? 1 : 0,
                  transition: reducedMotion ? "none" : `opacity ${FADE_MS}ms cubic-bezier(0.4, 0, 0.2, 1)`,
                  zIndex: i === active ? 1 : 0,
                }}
              />
            ))}

            <Box
              sx={{
                position: "absolute",
                top: { xs: 14, md: 22 },
                ...(isRtl
                  ? { left: { xs: 14, md: 22 }, right: "auto" }
                  : { right: { xs: 14, md: 22 }, left: "auto" }),
                zIndex: 2,
                maxWidth: { xs: "64%", sm: 230 },
                px: { xs: 2, md: 2.4 },
                py: { xs: 1.15, md: 1.35 },
                bgcolor: WHITE,
                color: INK,
                borderRadius: "50% / 48%",
                boxShadow: softShadow,
                textAlign: "center",
                animation: `${floatSubtle} 4.8s ease-in-out infinite`,
                "@media (prefers-reduced-motion: reduce)": { animation: "none" },
              }}>
              <Typography
                component="span"
                sx={{
                  display: "block",
                  fontWeight: 700,
                  fontSize: { xs: 11.5, md: 13 },
                  lineHeight: 1.55,
                  whiteSpace: "pre-line",
                }}>
                {t("hero.speechBubble")}
              </Typography>
            </Box>

            <Box
              sx={{
                position: "absolute",
                left: "50%",
                bottom: { xs: 10, md: 14 },
                transform: "translateX(-50%)",
                zIndex: 2,
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 0.4,
                px: 0.35,
                py: 0.2,
                bgcolor: "transparent",
                border: "none",
                boxShadow: "none",
              }}>
              <IconButton
                aria-label="Previous slide"
                size="small"
                onClick={() => goTo(active - 1)}
                sx={{ p: 0.1, color: WHITE, filter: "drop-shadow(0 1px 2px rgba(28,26,20,.35))" }}>
                {isRtl ? (
                  <KeyboardArrowRightRoundedIcon sx={{ fontSize: 14 }} />
                ) : (
                  <KeyboardArrowLeftRoundedIcon sx={{ fontSize: 14 }} />
                )}
              </IconButton>
              <Box
                sx={{
                  display: "flex",
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 0.5,
                  px: 0.15,
                }}>
                {HERO_SLIDES.map((_, i) => {
                  const isActive = i === active;
                  return (
                    <Box
                      key={i}
                      component="button"
                      type="button"
                      aria-label={`Slide ${i + 1}`}
                      aria-current={isActive ? "true" : undefined}
                      onClick={() => goTo(i)}
                      sx={{
                        width: isActive ? 12 : 5,
                        height: 5,
                        p: 0,
                        border: 0,
                        borderRadius: radii.pill,
                        cursor: "pointer",
                        bgcolor: isActive ? WHITE : "color-mix(in srgb, var(--paper-0) 55%, transparent)",
                        boxShadow: "0 1px 2px rgba(28,26,20,.25)",
                        transition: "width 0.28s ease, background-color 0.28s ease",
                      }}
                    />
                  );
                })}
              </Box>
              <IconButton
                aria-label="Next slide"
                size="small"
                onClick={() => goTo(active + 1)}
                sx={{ p: 0.1, color: WHITE, filter: "drop-shadow(0 1px 2px rgba(28,26,20,.35))" }}>
                {isRtl ? (
                  <KeyboardArrowLeftRoundedIcon sx={{ fontSize: 14 }} />
                ) : (
                  <KeyboardArrowRightRoundedIcon sx={{ fontSize: 14 }} />
                )}
              </IconButton>
            </Box>
          </Box>
        </Box>
      </Box>
    </Section>
  );
}
