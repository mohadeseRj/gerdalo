"use client";

import { useEffect, useState, useRef } from "react";
import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { mediaUrl, type HomeContent } from "@/lib/site-content";
import { Link } from "@/i18n/routing";
import { ACCOUNT_BASE, STUDIO_BASE } from "@/lib/redirects";
import { useAuth } from "@/contexts/AuthContext";
import { useMarketplaceLogin } from "@/components/website/auth/useMarketplaceLogin";
import { FullWidthLayout } from "@/components/website/layout";
import { fadeIn, floatSubtle, shimmer } from "@/components/website/homepage/animations";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
import { CONTENT_MAX_WIDTH, INK, MUTED, YELLOW, radii, softShadow } from "@/components/website/GerdaloUI";

const contentGutterPad = {
  xs: 2.5,
  md: `max(32px, calc((100vw - ${CONTENT_MAX_WIDTH}px) / 2 + 32px))`,
} as const;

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
const HERO_IMAGE_WAVE_CLIP = "hero-image-wave-clip";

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
      <path d="M12 2v20M2 12h20M5.6 5.6l12.8 12.8M18.4 5.6 5.6 18.4" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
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

function HeroImageWaveClip() {
  return (
    <Box aria-hidden component="svg" width={0} height={0} sx={{ position: "absolute", overflow: "hidden" }}>
      <defs>
        <clipPath id={HERO_IMAGE_WAVE_CLIP} clipPathUnits="objectBoundingBox">
          <path d="M0,0 H1 V0.91 C0.78,0.91 0.66,0.97 0.5,0.97 C0.34,0.97 0.22,0.91 0,0.91 Z" />
        </clipPath>
      </defs>
    </Box>
  );
}

function HeroAtmosphere() {
  return (
    <Box
      aria-hidden
      sx={{
        position: "absolute",
        inset: 0,
        zIndex: 0,
        overflow: "hidden",
        pointerEvents: "none",
      }}>
      <Box
        sx={{
          position: "absolute",
          inset: 0,
          background: `
            radial-gradient(ellipse 55% 50% at 88% 22%, color-mix(in srgb, var(--yellow-100) 55%, transparent) 0%, transparent 70%),
            radial-gradient(ellipse 48% 42% at 18% 78%, color-mix(in srgb, var(--paper-100) 70%, transparent) 0%, transparent 68%),
            radial-gradient(ellipse 36% 34% at 42% 18%, color-mix(in srgb, var(--yellow-400) 10%, transparent) 0%, transparent 72%)
          `,
        }}
      />

      <Box
        sx={{
          position: "absolute",
          width: { xs: 260, md: 420 },
          height: { xs: 260, md: 420 },
          top: { xs: "-6%", md: "-8%" },
          insetInlineStart: { xs: "-12%", md: "-6%" },
          borderRadius: "50%",
          border: "1px solid color-mix(in srgb, var(--line) 70%, transparent)",
          opacity: 0.7,
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: { xs: 160, md: 260 },
          height: { xs: 160, md: 260 },
          top: { xs: "4%", md: "6%" },
          insetInlineStart: { xs: "2%", md: "8%" },
          borderRadius: "50%",
          bgcolor: "color-mix(in srgb, var(--yellow-500) 7%, transparent)",
          animation: `${floatSubtle} 7s ease-in-out infinite`,
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: { xs: 100, md: 160 },
          height: { xs: 100, md: 160 },
          top: { xs: "18%", md: "22%" },
          insetInlineEnd: { xs: "8%", md: "38%" },
          borderRadius: radii.lg,
          border: "1px solid color-mix(in srgb, var(--line) 65%, transparent)",
          transform: "rotate(16deg)",
          opacity: 0.55,
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: { xs: 56, md: 84 },
          height: { xs: 56, md: 84 },
          bottom: { xs: "18%", md: "22%" },
          insetInlineStart: { xs: "12%", md: "22%" },
          borderRadius: radii.md,
          bgcolor: "color-mix(in srgb, var(--yellow-500) 8%, transparent)",
          transform: "rotate(-12deg)",
          animation: `${floatSubtle} 5.5s ease-in-out 0.6s infinite`,
          "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: { xs: 40, md: 64 },
          height: { xs: 40, md: 64 },
          top: { xs: "28%", md: "16%" },
          insetInlineEnd: { xs: "18%", md: "12%" },
          borderRadius: "50%",
          border: "1px solid color-mix(in srgb, var(--yellow-600) 28%, transparent)",
          opacity: 0.8,
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: 10,
          height: 10,
          top: "42%",
          insetInlineStart: "30%",
          borderRadius: "50%",
          bgcolor: "color-mix(in srgb, var(--yellow-600) 40%, transparent)",
          display: { xs: "none", md: "block" },
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: 6,
          height: 6,
          bottom: "32%",
          insetInlineEnd: "48%",
          borderRadius: "50%",
          bgcolor: "color-mix(in srgb, var(--ink-400) 28%, transparent)",
          display: { xs: "none", md: "block" },
        }}
      />
      <Box
        sx={{
          position: "absolute",
          width: { xs: 72, md: 110 },
          height: { xs: 72, md: 110 },
          bottom: { xs: "8%", md: "10%" },
          insetInlineEnd: { xs: "6%", md: "28%" },
          borderRadius: "50%",
          border: "1px solid color-mix(in srgb, var(--line) 55%, transparent)",
          opacity: 0.5,
        }}
      />
    </Box>
  );
}

export default function HeroSection({ content }: { content?: HomeContent["hero"] }) {
  const t = useTranslations("common.website.home");
  const labels = useTranslations("common.interfaceLabels");
  const openLogin = useMarketplaceLogin();
  const { user } = useAuth();
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const reducedMotion = useReducedMotion();
  const [active, setActive] = useState(0);
  const slides = content?.slides.length ? content.slides.map(mediaUrl) : [...HERO_SLIDES];
  const slideCount = slides.length;
  // Only the slides already shown and the one coming next are downloaded.
  const wanted = useRef(new Set([0]));
  const [settled, setSettled] = useState(false);
  wanted.current.add(active);
  if (settled) wanted.current.add((active + 1) % slideCount);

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
    <FullWidthLayout
      sx={{
        position: "relative",
        width: "100%",
        maxWidth: "1920px",
        mx: "auto",
        overflow: "hidden",
        bgcolor: "transparent",
        minHeight: { xs: "auto", md: 380, xmd: 440, lg: 640 },
      }}>
      <HeroAtmosphere />
      <HeroImageWaveClip />

      <Box
        sx={{
          position: "relative",
          zIndex: 1,
          width: "100%",
          display: "flex",
          flexDirection: { xs: "column", md: "row" },
          alignItems: "stretch",
          minHeight: { md: 380, xmd: 440, lg: 640 },
        }}>
        <Box
          sx={{
            flex: { md: "0 0 36%", xmd: "0 0 34%", lg: "0 0 32%" },
            width: { xs: "100%", md: "36%", xmd: "34%", lg: "32%" },
            maxWidth: { md: "36%", xmd: "34%", lg: "32%" },
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            justifyContent: "center",
            pt: { xs: 11, md: 10, xmd: 11, lg: 14 },
            pb: { xs: 0, md: 2.5, xmd: 3, lg: 4 },
            mb: { xs: 3, md: 0 },
            ps: contentGutterPad,
            pe: { xs: 2.5, md: 1.5, xmd: 2, lg: 3 },
            ...fadeInSx(0),
          }}>
          <Box
            sx={{
              paddingInlineStart: { xs: "8%", md: "10%" },
              display: "inline-flex",
              alignItems: "center",
              gap: { xs: 1.1, md: 0.75, xmd: 0.9, lg: 1.1 },
              mb: { xs: 1.5, md: 1, xmd: 1.25, lg: 2 },
              alignSelf: "flex-start",
            }}>
            <Box
              aria-hidden
              sx={{
                width: { xs: 24, md: 18, xmd: 20, lg: 24 },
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
                fontSize: { xs: 12.5, md: 11, xmd: 12, lg: 13.5 },
                lineHeight: 1.5,
              }}>
              {content?.eyebrow ?? t("hero.eyebrow")}
            </Typography>
          </Box>

          <Typography
            component="h1"
            sx={{
              m: 0,
              paddingInlineStart: { xs: "8%", md: "10%" },
              color: INK,
              fontWeight: 800,
              fontSize: { xs: 28, md: 22, xmd: 28, lg: 46 },
              lineHeight: { xs: 1.28, md: 1.3, xmd: 1.3, lg: 1.28 },
            }}>
            <Box component="span" sx={{ display: "block" }}>
              {content?.titleLine1 ?? t("hero.titleLine1")}
            </Box>
            <Box
              component="span"
              sx={{
                display: "inline-flex",
                alignItems: "center",
                gap: 1.1,
                mt: 0.4,
                mb: 2,
              }}>
              <Box
                component="span"
                sx={{
                  position: "relative",
                  display: "inline-block",
                  zIndex: 0,
                  pb: "0.18em",
                }}>
                {content?.titleAccent ?? t("hero.titleAccent")}
                <BrushUnderline />
              </Box>
              <SparkBurst size={20} />
            </Box>
          </Typography>

          <Box component="ul" sx={{ m: 0, py: 0, paddingInlineStart: { xs: "8%", md: "10%" }, listStyle: "none",
            display: "grid", gap: 1, color: "var(--ink-700)" }}>
            {(content?.benefits ?? (["choices", "madeToOrder", "supportArtists"] as const).map(key => t(`hero.benefits.${key}`))).map(benefit => (
              <Box component="li" key={benefit} sx={{ display: "flex", gap: 1, alignItems: "flex-start" }}>
                <CheckRoundedIcon aria-hidden sx={{ fontSize: 18, color: INK, flexShrink: 0 }} />
                <Typography variant="body2">{benefit}</Typography>
              </Box>
            ))}
          </Box>

          <Box
            sx={{
              display: "flex",
              paddingInlineStart: { xs: "8%", md: "10%" },
              flexWrap: "wrap",
              gap: 1,
              mt: { xs: 2.75, md: 2, xmd: 2.25, lg: 3.5 },
              width: "100%",
            }}>
            <Button
              component={Link}
              prefetch={false}
              href={user?.can_sell ? STUDIO_BASE : "/studio/become-designer/"}
              variant="contained"
              sx={{ minHeight: 44, borderRadius: radii.md }}>
              {t("hero.designerSignIn")}
            </Button>
            <Button type="button" onClick={() => openLogin()} variant="outlined"
              sx={{ minHeight: 44, borderRadius: radii.md }}>
              {t("hero.buyerSignIn")}
            </Button>
          </Box>
        </Box>

        <Box
          sx={{
            position: "relative",
            flex: { md: "0 0 64%", xmd: "0 0 66%", lg: "0 0 68%" },
            width: { xs: "100%", md: "64%", xmd: "66%", lg: "68%" },
            maxWidth: { md: "64%", xmd: "66%", lg: "68%" },
            minWidth: 0,
            alignSelf: "stretch",
            ...fadeInSx(120),
          }}>
          <Box
            sx={{
              position: "relative",
              width: "100%",
              height: { xs: "auto", md: "100%" },
              aspectRatio: { xs: "4 / 3", md: "unset" },
              minHeight: { md: "100%" },
              maxHeight: { md: 380, xmd: 440, lg: "none" },
              overflow: "hidden",
              lineHeight: 0,
              clipPath: `url(#${HERO_IMAGE_WAVE_CLIP})`,
              WebkitClipPath: `url(#${HERO_IMAGE_WAVE_CLIP})`,
              WebkitMaskImage: {
                md: "linear-gradient(to left, #000 88%, transparent 100%)",
              },
              maskImage: {
                md: "linear-gradient(to left, #000 88%, transparent 100%)",
              },
            }}>
            {slides.map((src, i) => wanted.current.has(i) && (
              <Image
                key={src}
                src={src}
                alt={i === active ? content?.imageAlt ?? t("heroImageAlt") : ""}
                unoptimized={!src.startsWith("/images/")}
                fill
                priority={i === 0}
                onLoad={i === 0 ? () => setSettled(true) : undefined}
                sizes="(max-width: 900px) 100vw, 67vw"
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
          </Box>

          <Box
            sx={{
              position: "absolute",
              bottom: { xs: "auto", md: 80, xmd: 100 },
              top: { xs: 15, md: "auto" },
              left: { xs: 12, md: 40, xmd: 60 },
              right: "auto",
              zIndex: 2,
              maxWidth: { xs: "64%", md: 230 },
              px: { xs: 2, md: 2.4 },
              py: { xs: 1.15, md: 1.35 },
              bgcolor: "color-mix(in srgb, var(--paper-0) 55%, transparent)",
              backdropFilter: "blur(14px) saturate(1.15)",
              WebkitBackdropFilter: "blur(14px) saturate(1.15)",
              border: "1px solid color-mix(in srgb, var(--paper-0) 55%, var(--line))",
              color: INK,
              borderRadius: "50% / 48%",
              boxShadow: `
              0 0 0 1px color-mix(in srgb, var(--paper-0) 70%, transparent),
              0 0 18px color-mix(in srgb, var(--paper-0) 65%, transparent),
              0 0 36px color-mix(in srgb, var(--paper-0) 40%, transparent),
              ${softShadow}
            `,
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
              {content?.speechBubble ?? t("hero.speechBubble")}
            </Typography>
          </Box>

          <Box
            sx={{
              position: "absolute",
              left: "50%",
              bottom: { xs: 14, md: 20 },
              transform: "translateX(-50%)",
              zIndex: 2,
              display: "flex",
              flexDirection: "row",
              alignItems: "center",
              gap: 0.4,
              px: 0.35,
              py: 0.2,
            }}>
            <IconButton
              aria-label={labels("previousSlide")}
              size="small"
              onClick={() => goTo(active - 1)}
              sx={{ p: 0.1, color: INK, filter: "drop-shadow(0 1px 2px rgba(28,26,20,.2))" }}>
              {isRtl ? <KeyboardArrowRightRoundedIcon sx={{ fontSize: 16 }} /> : <KeyboardArrowLeftRoundedIcon sx={{ fontSize: 16 }} />}
            </IconButton>
            <Box
              sx={{
                display: "flex",
                flexDirection: "row",
                alignItems: "center",
                gap: 0.5,
                px: 0.15,
              }}>
              {slides.map((_, i) => {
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
                      width: isActive ? 14 : 6,
                      height: 6,
                      p: 0,
                      border: 0,
                      borderRadius: radii.pill,
                      cursor: "pointer",
                      bgcolor: isActive ? YELLOW : "color-mix(in srgb, var(--ink-400) 35%, transparent)",
                      boxShadow: isActive ? "0 1px 2px rgba(28,26,20,.12)" : "none",
                      transition: "width 0.28s ease, background-color 0.28s ease",
                    }}
                  />
                );
              })}
            </Box>
            <IconButton
              aria-label={labels("nextSlide")}
              size="small"
              onClick={() => goTo(active + 1)}
              sx={{ p: 0.1, color: INK, filter: "drop-shadow(0 1px 2px rgba(28,26,20,.2))" }}>
              {isRtl ? <KeyboardArrowLeftRoundedIcon sx={{ fontSize: 16 }} /> : <KeyboardArrowRightRoundedIcon sx={{ fontSize: 16 }} />}
            </IconButton>
          </Box>
        </Box>
      </Box>
    </FullWidthLayout>
  );
}
