"use client";

import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import NearMeOutlinedIcon from "@mui/icons-material/NearMeOutlined";
import BrushOutlinedIcon from "@mui/icons-material/BrushOutlined";
import FavoriteBorderOutlinedIcon from "@mui/icons-material/FavoriteBorderOutlined";
import AllInclusiveOutlinedIcon from "@mui/icons-material/AllInclusiveOutlined";
import type { SvgIconComponent } from "@mui/icons-material";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { Section } from "@/components/website/ds";
import { FullWidthLayout } from "@/components/website/layout";
import { useInView } from "@/hooks/useInView";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";
import { animate } from "@/components/website/homepage/animations";
import {
  BORDER,
  INK,
  MUTED,
  primaryButtonSx,
  radii,
  SOFT,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

const HERO_IMAGE = "/images/about_us/global-shipping-ecommerce-3d-illustration.webp";
const HOW_IT_WORKS_STEPS = [
  { id: "1", image: "/images/about_us/minimal-laptop-T-shirt-mockup-scene.webp" },
  { id: "2", image: "/images/about_us/golden-yellow-hoodie-on-cream-backdrop.webp" },
  { id: "3", image: "/images/about_us/golden-shipping-box-with-oversized-cursor.webp" },
  { id: "4", image: "/images/about_us/globe-delivery-route-and-truck.webp" },
] as const;
const VALUE_ITEMS = ["1", "2", "3"] as const;
const SECTION_PY = { xs: 5, md: 9 } as const;

const PRODUCTION_FEATURES: { id: "1" | "2" | "3"; Icon: SvgIconComponent }[] = [
  { id: "1", Icon: ShoppingBagOutlinedIcon },
  { id: "2", Icon: CategoryOutlinedIcon },
  { id: "3", Icon: NearMeOutlinedIcon },
];

const VALUE_ICONS: SvgIconComponent[] = [
  BrushOutlinedIcon,
  FavoriteBorderOutlinedIcon,
  AllInclusiveOutlinedIcon,
];

const WAVE_STROKE = "color-mix(in srgb, var(--yellow-500) 70%, transparent)";

const h1Sx = {
  color: INK,
  fontWeight: 800,
  fontSize: { xs: 26, sm: 34, md: 44 },
  lineHeight: { xs: 1.35, md: 1.25 },
  letterSpacing: "-0.015em",
} as const;

const h2Sx = {
  color: INK,
  fontWeight: 800,
  fontSize: { xs: 22, sm: 26, md: 30 },
  lineHeight: 1.35,
} as const;

const bodySx = {
  color: MUTED,
  fontSize: { xs: 14.5, md: 15.5 },
  lineHeight: 1.9,
} as const;

function WaveSegment({ flip }: { flip?: boolean }) {
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="0 0 100 36"
      preserveAspectRatio="none"
      sx={{
        display: { xs: "none", md: "block" },
        position: "absolute",
        top: 0,
        left: "50%",
        width: "calc(100% + var(--how-gap))",
        height: 36,
        zIndex: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}>
      <path
        d={flip ? "M 0 18 C 28 34, 72 2, 100 18" : "M 0 18 C 28 2, 72 34, 100 18"}
        fill="none"
        stroke={WAVE_STROKE}
        strokeWidth="1.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </Box>
  );
}

function HowItWorksWaveMobile() {
  return (
    <Box
      aria-hidden
      component="svg"
      viewBox="0 0 400 480"
      preserveAspectRatio="none"
      sx={{
        display: { xs: "block", md: "none" },
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        zIndex: 0,
        pointerEvents: "none",
        overflow: "visible",
      }}>
      <path
        d="M 100 96
           C 150 70, 200 122, 250 96
           S 280 70, 300 96
           C 340 150, 360 220, 300 280
           C 250 330, 160 320, 100 360
           C 150 390, 200 330, 250 360
           S 280 390, 300 360"
        fill="none"
        stroke={WAVE_STROKE}
        strokeWidth="1.5"
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
      {[
        [100, 96],
        [300, 96],
        [100, 360],
        [300, 360],
      ].map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} cx={cx} cy={cy} r="4" fill="var(--yellow-500)" />
      ))}
    </Box>
  );
}

export default function AboutPageClient() {
  const t = useTranslations("common.website.about");
  const reduced = useReducedMotion();
  const heroView = useInView(0.12, true);

  return (
    <Box
      sx={{
        bgcolor: WHITE,
        color: INK,
        overflowX: "hidden",
        fontFamily: "var(--fontFamily)",
        "& .MuiTypography-root, & .MuiButton-root": { fontFamily: "var(--fontFamily)" },
      }}>
      {/* 1. Hero */}
      <FullWidthLayout
        sx={{
          position: "relative",
          overflow: "clip",
          isolation: "isolate",
          bgcolor: SOFT,
        }}>
        <Section
          component="header"
          sx={{
            position: "relative",
            zIndex: 1,
            py: { xs: 3, sm: 3.5, md: 5 },
          }}>
          <Box
            ref={heroView.ref}
            sx={{
              display: "flex",
              flexDirection: { xs: "column", md: "row" },
              alignItems: "center",
              justifyContent: "space-between",
              columnGap: { md: 5 },
              rowGap: { xs: 3, md: 0 },
              maxWidth: 1080,
              mx: "auto",
              width: "100%",
              minWidth: 0,
            }}>
            <Box
              sx={{
                flex: { md: "1 1 0" },
                minWidth: 0,
                maxWidth: { md: 520 },
                textAlign: "start",
                ...animate(heroView.inView, reduced, 0),
              }}>
              <Box
                component="p"
                sx={{
                  m: 0,
                  mb: { xs: 1.25, md: 1.5 },
                  display: "inline-flex",
                  alignItems: "center",
                  px: 1.35,
                  py: 0.4,
                  borderRadius: radii.pill,
                  bgcolor: YELLOW,
                  color: INK,
                  fontSize: { xs: 11, md: 12 },
                  fontWeight: 700,
                  lineHeight: 1.35,
                }}>
                {t("heroLabel")}
              </Box>

              <Typography
                component="h1"
                sx={{
                  ...h1Sx,
                  mb: { xs: 1.5, md: 2 },
                  whiteSpace: "pre-line",
                  ...animate(heroView.inView, reduced, 70),
                }}>
                {t("title")}
              </Typography>

              <Typography
                sx={{
                  ...bodySx,
                  maxWidth: 460,
                  ...animate(heroView.inView, reduced, 140),
                }}>
                {t("heroDescription")}
              </Typography>
            </Box>

            <Box
              sx={{
                flex: "0 0 auto",
                position: "relative",
                width: { xs: 200, sm: 240, md: 300 },
                aspectRatio: "1630 / 909",
                ...animate(heroView.inView, reduced, 110),
              }}>
              <Image
                src={HERO_IMAGE}
                alt={t("imageAlt")}
                fill
                sizes="(max-width: 900px) 240px, 300px"
                priority
                style={{ objectFit: "contain" }}
              />
            </Box>
          </Box>
        </Section>
      </FullWidthLayout>

      {/* 2. Story */}
      <Section sx={{ py: SECTION_PY }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            alignItems: { xs: "stretch", md: "center" },
            gap: { xs: 3, md: 5 },
            maxWidth: 1080,
            mx: "auto",
            width: "100%",
          }}>
          <Box
            sx={{
              flex: { md: "0 0 44%" },
              width: { xs: "100%", md: "44%" },
              order: { xs: 1, md: 2 },
              height: { xs: 220, md: 300 },
              borderRadius: radii.lg,
              overflow: "hidden",
              border: `1px solid ${BORDER}`,
              bgcolor: SOFT,
              position: "relative",
            }}>
            <Image
              src={"/images/about_us/botanical-sketchbook-and-daisy-mug.webp"}
              alt={t("origin.imageAlt")}
              fill
              sizes="(max-width: 900px) 100vw, 44vw"
              style={{ objectFit: "contain" }}
            />
          </Box>

          <Box
            sx={{
              flex: { md: "1 1 0" },
              minWidth: 0,
              order: { xs: 2, md: 1 },
              textAlign: "start",
            }}>
            <Typography component="h2" sx={{ ...h2Sx, mb: { xs: 1.75, md: 2.25 } }}>
              {t("origin.title")}
            </Typography>
            <Typography sx={{ ...bodySx, whiteSpace: "pre-line" }}>{t("origin.body")}</Typography>
          </Box>
        </Box>
      </Section>

      {/* 4. How it works */}
      <Section sx={{ py: SECTION_PY }}>
        <Box sx={{ maxWidth: 1080, mx: "auto", width: "100%" }}>
          <Typography component="h2" sx={{ ...h2Sx, textAlign: "center", mb: 1 }}>
            {t("howItWorks.title")}
          </Typography>
          <Typography
            sx={{
              ...bodySx,
              textAlign: "center",
              mb: { xs: 3.5, md: 4.5 },
              maxWidth: 480,
              mx: "auto",
            }}>
            {t("howItWorks.subtitle")}
          </Typography>

          <Box
            dir="ltr"
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "repeat(2, 1fr)", md: "repeat(4, 1fr)" },
              columnGap: { xs: 2, md: 2.5 },
              rowGap: { xs: 3.5, md: 0 },
              position: "relative",
              "--how-gap": "20px",
            }}>
            <HowItWorksWaveMobile />

            {HOW_IT_WORKS_STEPS.map((step, index) => (
              <Box
                key={step.id}
                sx={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  textAlign: "center",
                  px: { xs: 0.5, md: 0.75 },
                  position: "relative",
                  zIndex: 1,
                }}>
                <Box
                  sx={{
                    position: "relative",
                    width: { xs: 96, md: 120 },
                    height: { xs: 60, md: 76 },
                    mb: { xs: 2, md: 0 },
                  }}>
                  <Image
                    src={step.image}
                    alt={t(`howItWorks.steps.${step.id}.title`)}
                    fill
                    sizes="120px"
                    style={{ objectFit: "contain" }}
                  />
                </Box>

                <Box
                  sx={{
                    position: "relative",
                    width: "100%",
                    height: { xs: 0, md: 36 },
                    my: { xs: 0, md: 1.25 },
                    display: { xs: "none", md: "flex" },
                    alignItems: "center",
                    justifyContent: "center",
                  }}>
                  {index < HOW_IT_WORKS_STEPS.length - 1 && <WaveSegment flip={index % 2 === 1} />}
                  <Box
                    sx={{
                      position: "relative",
                      zIndex: 1,
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      bgcolor: YELLOW,
                      boxShadow: "0 0 0 3px var(--paper-0)",
                      flexShrink: 0,
                    }}
                  />
                </Box>

                <Typography
                  sx={{
                    color: YELLOW,
                    fontWeight: 800,
                    fontSize: { xs: 22, md: 28 },
                    lineHeight: 1,
                    letterSpacing: "0.02em",
                    mb: 0.85,
                    mt: { xs: 0.25, md: 0.25 },
                  }}>
                  {t(`howItWorks.steps.${step.id}.number`)}
                </Typography>

                <Typography
                  dir="rtl"
                  sx={{
                    color: INK,
                    fontWeight: 700,
                    fontSize: { xs: 14, md: 15.5 },
                    lineHeight: 1.4,
                    mb: 0.65,
                  }}>
                  {t(`howItWorks.steps.${step.id}.title`)}
                </Typography>

                <Typography
                  dir="rtl"
                  sx={{
                    color: MUTED,
                    fontSize: { xs: 13, md: 14 },
                    lineHeight: 1.7,
                    maxWidth: 200,
                  }}>
                  {t(`howItWorks.steps.${step.id}.description`)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Section>

      {/* 5. For whom */}
      <Section sx={{ py: SECTION_PY }}>
        <Box sx={{ maxWidth: 900, mx: "auto", width: "100%", textAlign: "center" }}>
          <Typography component="h2" sx={{ ...h2Sx, mb: 1.25 }}>
            {t("bridge.title")}
          </Typography>
          <Typography
            sx={{
              ...bodySx,
              mb: { xs: 3, md: 3.5 },
              maxWidth: 560,
              mx: "auto",
            }}>
            {t("bridge.body")}
          </Typography>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
              gap: 2,
              textAlign: "start",
            }}>
            {(
              [
                { title: "forDesignerTitle", body: "forDesignerBody", Icon: BrushOutlinedIcon },
                { title: "forBuyerTitle", body: "forBuyerBody", Icon: FavoriteBorderOutlinedIcon },
              ] as const
            ).map(({ title, body, Icon }) => (
              <Box
                key={title}
                sx={{
                  p: { xs: 2.25, md: 2.5 },
                  borderRadius: radii.lg,
                  border: `1px solid ${BORDER}`,
                  bgcolor: WHITE,
                }}>
                <Icon sx={{ color: YELLOW, fontSize: 22, mb: 1.25 }} />
                <Typography
                  sx={{
                    color: INK,
                    fontWeight: 700,
                    fontSize: { xs: 16, md: 17 },
                    lineHeight: 1.4,
                    mb: 0.75,
                  }}>
                  {t(`bridge.${title}`)}
                </Typography>
                <Typography sx={{ color: MUTED, fontSize: { xs: 13.5, md: 14.5 }, lineHeight: 1.75 }}>
                  {t(`bridge.${body}`)}
                </Typography>
              </Box>
            ))}
          </Box>
        </Box>
      </Section>

      {/* 6. Production nearer to customer */}
      <Section sx={{ py: SECTION_PY }}>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            alignItems: "stretch",
            gap: { xs: 3, md: 2 },
            maxWidth: 1080,
            mx: "auto",
            width: "100%",
          }}>
          <Box
            sx={{
              flex: { md: "0 0 46%" },
              width: { xs: "100%", md: "46%" },
              maxWidth: { md: 480 },
              order: { xs: 1, md: 2 },
              borderRadius: radii.lg,
              overflow: "hidden",
              position: "relative",
              height: { xs: 240, md: "auto" },
              minHeight: { xs: 240, md: 0 },
              border: `1px solid ${BORDER}`,
              bgcolor: SOFT,
            }}>
            <Image
              src={"/images/about_us/blue-abstract-artwork-on-laptop-and-mug.webp"}
              alt={t("nationwide.imageAlt")}
              fill
              sizes="(max-width: 900px) 100vw, 480px"
              style={{ objectFit: "cover" }}
            />
          </Box>

          <Box
            sx={{
              flex: { md: "1 1 0" },
              minWidth: 0,
              order: { xs: 2, md: 1 },
              textAlign: "start",
            }}>
            <Typography component="h2" sx={{ ...h2Sx, mb: { xs: 1.5, md: 1.75 }, maxWidth: 440 }}>
              {t("nationwide.title")}
            </Typography>
            <Typography sx={{ ...bodySx, mb: { xs: 2.75, md: 3 }, maxWidth: 460 }}>
              {t("nationwide.body")}
            </Typography>

            <Box sx={{ display: "flex", flexDirection: "column", gap: 2.25 }}>
              {PRODUCTION_FEATURES.map(({ id, Icon }) => (
                <Box key={id} sx={{ display: "flex", alignItems: "flex-start", gap: 1.5 }}>
                  <Icon sx={{ color: YELLOW, fontSize: 22, mt: 0.2, flexShrink: 0 }} />
                  <Box sx={{ minWidth: 0 }}>
                    <Typography
                      sx={{
                        color: INK,
                        fontWeight: 700,
                        fontSize: { xs: 15, md: 16 },
                        lineHeight: 1.4,
                        mb: 0.35,
                      }}>
                      {t(`nationwide.features.${id}.title`)}
                    </Typography>
                    <Typography sx={{ color: MUTED, fontSize: { xs: 13.5, md: 14.5 }, lineHeight: 1.7 }}>
                      {t(`nationwide.features.${id}.description`)}
                    </Typography>
                  </Box>
                </Box>
              ))}
            </Box>
          </Box>
        </Box>
      </Section>

      {/* 7. Value strip */}
      <Box sx={{ bgcolor: SOFT, py: { xs: 4, md: 5 } }}>
        <Box sx={{ maxWidth: 960, mx: "auto", width: "100%", px: { xs: 2.5, md: 0 } }}>
          <Typography
            component="h2"
            sx={{
              color: INK,
              fontWeight: 800,
              fontSize: { xs: 18, md: 20 },
              textAlign: "center",
              mb: { xs: 2.5, md: 3 },
            }}>
            {t("valueStrip.title")}
          </Typography>

          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: { xs: "1fr", sm: "repeat(3, 1fr)" },
              gap: { xs: 2.25, md: 2.5 },
            }}>
            {VALUE_ITEMS.map((id, index) => {
              const Icon = VALUE_ICONS[index];
              return (
                <Box key={id} sx={{ textAlign: "center", px: 1 }}>
                  <Icon sx={{ color: YELLOW, fontSize: 22, mb: 1 }} />
                  <Typography
                    sx={{
                      color: INK,
                      fontWeight: 700,
                      fontSize: { xs: 14.5, md: 15 },
                      mb: 0.5,
                    }}>
                    {t(`valueStrip.items.${id}.title`)}
                  </Typography>
                  <Typography sx={{ color: MUTED, fontSize: { xs: 13, md: 13.5 }, lineHeight: 1.65 }}>
                    {t(`valueStrip.items.${id}.description`)}
                  </Typography>
                </Box>
              );
            })}
          </Box>
        </Box>
      </Box>

      {/* 8. Still building */}
      <Section sx={{ py: SECTION_PY }}>
        <Box sx={{ maxWidth: 640, mx: "auto", width: "100%", textAlign: "start" }}>
          <Typography component="h2" sx={{ ...h2Sx, mb: { xs: 1.75, md: 2.25 } }}>
            {t("future.title")}
          </Typography>
          <Typography sx={{ ...bodySx, whiteSpace: "pre-line" }}>{t("future.body")}</Typography>
        </Box>
      </Section>

      {/* 9. Final CTA */}
      <Box sx={{ bgcolor: SOFT, py: { xs: 5, md: 7 }, textAlign: "center" }}>
        <Box sx={{ maxWidth: 480, mx: "auto", px: 2.5 }}>
          <Typography component="h2" sx={{ ...h2Sx, mb: 1.5 }}>
            {t("ctaTitle")}
          </Typography>
          <Typography sx={{ ...bodySx, mb: 3.5 }}>{t("ctaDescription")}</Typography>
          <Button
            component={Link}
            href={PageUrls.Website.Products}
            sx={{
              ...primaryButtonSx,
              px: { xs: 4, md: 4.5 },
              py: 1.25,
              width: { xs: "100%", sm: "auto" },
            }}>
            {t("ctaPrimary")}
          </Button>
        </Box>
      </Box>
    </Box>
  );
}
