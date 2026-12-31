"use client";
import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { Swiper, SwiperSlide } from "swiper/react";
import { Link } from "@/i18n/routing";
import { mediaUrl, type FeaturedDesign } from "@/lib/site-content";
import Button from "@mui/material/Button";
import { Section } from "@/components/website/ds";
import { fadeIn, fadeUp } from "@/components/website/homepage/animations";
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

function PopularDesignsTopCurve() {
  return (
    <Box
      component="svg"
      aria-hidden="true"
      focusable={false}
      viewBox="0 0 1440 190"
      preserveAspectRatio="none"
      sx={{
        display: "block",
        width: "100%",
        height: { xs: 66, md: 82, xmd: 102, lg: 114 },
        color: CREAM,
        flexShrink: 0,
      }}
    >
      <path
        fill="currentColor"
        d="M0 6
           C0 95 48 119 190 122
           C420 126 1030 122 1250 122
           C1372 122 1432 130 1440 185
           V190 H0 Z"
      />
    </Box>
  );
}

// The card body is one stretched link; designer and product links sit above it.
const above = { position: "relative", zIndex: 1 } as const;
const pictureUrl = (path: string | null) => mediaUrl(path) || "";

function DesignCard({
  item,
  index,
}: {
  item: FeaturedDesign;
  index: number;
}) {
  const t = useTranslations("common.website.home.popularDesigns");
  const designHref = "/designs/" + encodeURIComponent(item.slug);
  const tag = [item.style, item.topic].filter(Boolean).join(" / ");
  return (
    <Box
      component="article"
      sx={{
        position: "relative",
        display: "flex",
        flexDirection: "column",
        height: "100%",
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: radii.lg,
        boxShadow: softShadow,
        p: 1.1,
        color: "inherit",
        minWidth: 0,
        width: "100%",
        transition: "transform 180ms ease, box-shadow 180ms ease",
        animation: `${fadeUp} 0.65s cubic-bezier(0.22, 1, 0.36, 1) ${120 + index * 90}ms both`,
        "@media (prefers-reduced-motion: reduce)": { animation: "none" },
        "&:hover": {
          transform: "translateY(-3px)",
          boxShadow: softShadow,
          borderColor: "color-mix(in srgb, var(--ink-400) 45%, var(--line))",
          "@media (prefers-reduced-motion: reduce)": { transform: "none" },
        },
      }}>
      <Box component={Link} prefetch={false} href={designHref} aria-label={item.title}
        sx={{ position: "absolute", inset: 0, borderRadius: "inherit" }} />
      <Box
        sx={{
          position: "relative",
          borderRadius: radii.sm,
          overflow: "hidden",
          aspectRatio: "1 / 1",
          bgcolor: "var(--paper-100)",
          // Clicks on the picture reach the stretched card link under it.
          pointerEvents: "none",
        }}>
        <Box component="img" src={pictureUrl(item.image)} alt={item.title} loading="lazy"
          sx={{ width: "100%", height: "100%", objectFit: "cover" }} />
        {tag && <Box
          sx={{
            position: "absolute",
            top: 8,
            insetInlineStart: 8,
            px: 1,
            py: 0.4,
            borderRadius: radii.pill,
            bgcolor: WHITE,
            border: `1px solid ${BORDER}`,
            boxShadow: softShadow,
            fontSize: 10.5,
            fontWeight: 700,
            color: INK,
            lineHeight: 1.2,
            whiteSpace: "nowrap",
          }}>
          {tag}
        </Box>}
      </Box>
      <Box
        sx={{
          px: 0.25,
          pt: 1.1,
          pb: 1,
          display: "flex",
          alignItems: "baseline",
          justifyContent: "space-between",
          gap: 1,
        }}>
        <Typography
          component="h3"
          sx={{
            m: 0,
            color: INK,
            fontWeight: 800,
            fontSize: 14.5,
            lineHeight: 1.35,
            minWidth: 0,
          }}>
          {item.title}
        </Typography>
        {item.designer && <Typography
          component={Link} prefetch={false}
          href={"/designers/" + encodeURIComponent(item.designer.slug)}
          sx={{
            ...above,
            m: 0,
            color: MUTED,
            textDecoration: "none",
            fontWeight: 500,
            fontSize: 12,
            lineHeight: 1.45,
            flexShrink: 0,
            whiteSpace: "nowrap",
          }}>
          {t("artistCredit", { name: item.designer.name })}
        </Typography>}
      </Box>
      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 0.75,
          mt: "auto",
        }}>
        {item.products.map(product => (
          <Box
            key={product.slug}
            component={Link} prefetch={false}
            href={"/products/" + encodeURIComponent(product.slug)}
            aria-label={product.name}
            sx={{
              ...above,
              aspectRatio: "1 / 1",
              borderRadius: radii.sm,
              bgcolor: "var(--paper-100)",
              border: `1px solid ${BORDER}`,
              display: "grid",
              placeItems: "center",
              overflow: "hidden",
            }}>
            <Box component="img" src={pictureUrl(product.image)} alt="" loading="lazy"
              sx={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "contain", p: "6%", boxSizing: "border-box" }} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}
export default function PopularDesignsSection({ designs }: { designs: FeaturedDesign[] }) {
  const t = useTranslations("common.website.home.popularDesigns");
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const ArrowIcon = isRtl ? KeyboardArrowLeftRoundedIcon : KeyboardArrowRightRoundedIcon;
  if (!designs.length) return null;
  return (
    <Box component="section" sx={{ position: "relative", bgcolor: "transparent" }}>
      <PopularDesignsTopCurve />
      <Box
        sx={{
          bgcolor: CREAM,
          pt: { xs: 1, xmd: 0 },
          pb: { xs: 13, xmd: 15 },
        }}>
        <Section>
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", xmd: "row" },
              alignItems: { xs: "stretch", xmd: "flex-end" },
              justifyContent: "space-between",
              gap: { xs: 2.5, xmd: 4 },
              mb: { xs: 3.5, xmd: 4.5 },
              animation: `${fadeIn} 0.7s ease both`,
              "@media (prefers-reduced-motion: reduce)": { animation: "none" },
            }}>
            <Box sx={{ maxWidth: 560 }}>
              <Box
                sx={{
                  display: "inline-flex",
                  alignItems: "center",
                  px: 1.4,
                  py: 0.55,
                  mb: 1.25,
                  borderRadius: radii.pill,
                  bgcolor: YELLOW,
                  color: ON_ACCENT,
                  fontSize: 12,
                  fontWeight: 700,
                  lineHeight: 1.2,
                  border: "1px solid var(--yellow-600)",
                }}>
                {t("badge")}
              </Box>
              <Typography
                component="h2"
                sx={{
                  m: 0,
                  color: INK,
                  fontWeight: 800,
                  fontSize: { xs: 22, md: 26, xmd: 30 },
                  lineHeight: 1.35,
                }}>
                {t("title")}
              </Typography>
              <Typography
                sx={{
                  m: 0,
                  mt: 1.25,
                  maxWidth: 480,
                  color: MUTED,
                  fontSize: { xs: 13, xmd: 14 },
                  lineHeight: 1.85,
                  fontWeight: 500,
                }}>
                {t("description")}
              </Typography>
            </Box>
            <Button
              component={Link}
              href="/products?type=design"
              variant="soft"
              size="small"
              endIcon={<ArrowIcon sx={{ fontSize: 18 }} />}
              sx={{
                alignSelf: { xs: "flex-start", xmd: "flex-end" },
                flexShrink: 0,
                minHeight: 42,
                px: 2.25,
                fontSize: 13.5,
                gap: 0.5,
                "& .MuiButton-endIcon": { m: 0, marginInlineStart: 0.25 },
              }}>
              {t("viewAll")}
            </Button>
          </Box>
          <Box
            sx={{
              display: { xs: "none", lg: "grid" },
              gridTemplateColumns: "repeat(4, minmax(0, 1fr))",
              gap: 1.5,
              width: "100%",
            }}>
            {designs.map((item, index) => (
              <DesignCard key={item.id} item={item} index={index} />
            ))}
          </Box>
          <Box
            sx={{
              display: { xs: "block", lg: "none" },
              mx: -2.5,
              px: 2.5,
              "& .swiper:not(.swiper-initialized) .swiper-slide": { marginInlineEnd: "10px" },
              "& .popular-designs-swiper": {
                overflow: "visible",
              },
              "& .swiper-slide": {
                width: "240px !important",
                height: "auto",
                boxSizing: "border-box",
              },
            }}>
            <Swiper
              key={isRtl ? "rtl" : "ltr"}
              dir={isRtl ? "rtl" : "ltr"}
              className="popular-designs-swiper"
              slidesPerView="auto"
              spaceBetween={10}
              grabCursor
              watchOverflow>
              {designs.map((item, index) => (
                <SwiperSlide key={item.id} style={{ width: 240 }}>
                  <DesignCard item={item} index={index} />
                </SwiperSlide>
              ))}
            </Swiper>
          </Box>
        </Section>
      </Box>     
    </Box>
  );
}
