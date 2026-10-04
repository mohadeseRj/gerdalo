"use client";

import KeyboardArrowLeftRoundedIcon from "@mui/icons-material/KeyboardArrowLeftRounded";
import KeyboardArrowRightRoundedIcon from "@mui/icons-material/KeyboardArrowRightRounded";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { Swiper, SwiperSlide } from "swiper/react";
import "swiper/css";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import { Section } from "@/components/website/ds";
import { fadeIn, fadeUp } from "@/components/website/homepage/animations";
import {
  BORDER,
  INK,
  MUTED,
  ON_ACCENT,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";

type DesignId = "slantedSun" | "restlessGarden" | "midnightCat" | "goldenWings";
type MockupKind = "tshirt" | "tote" | "mug" | "phone" | "fabric";

type DesignItem = {
  id: DesignId;
  mockups: { kind: MockupKind; tone: string }[];
};

const DESIGNS: DesignItem[] = [
  {
    id: "slantedSun",
    mockups: [
      { kind: "tshirt", tone: "color-mix(in srgb, var(--ink-400) 14%, var(--paper-0))" },
      { kind: "tote", tone: "var(--paper-100)" },
      { kind: "tshirt", tone: "color-mix(in srgb, var(--ink-400) 14%, var(--paper-0))" },
    ],
  },
  {
    id: "restlessGarden",
    mockups: [
      { kind: "mug", tone: "color-mix(in srgb, var(--warning-bg) 85%, var(--paper-0))" },
      { kind: "fabric", tone: "var(--paper-100)" },
      { kind: "mug", tone: "color-mix(in srgb, var(--warning-bg) 85%, var(--paper-0))" },
    ],
  },
  {
    id: "midnightCat",
    mockups: [
      { kind: "tote", tone: "color-mix(in srgb, var(--danger-bg) 70%, var(--paper-0))" },
      { kind: "phone", tone: "var(--paper-100)" },
      { kind: "tote", tone: "color-mix(in srgb, var(--danger-bg) 70%, var(--paper-0))" },
    ],
  },
  {
    id: "goldenWings",
    mockups: [
      { kind: "phone", tone: "color-mix(in srgb, var(--yellow-100) 80%, var(--paper-0))" },
      { kind: "tshirt", tone: "var(--paper-100)" },
      { kind: "phone", tone: "color-mix(in srgb, var(--yellow-100) 80%, var(--paper-0))" },
    ],
  },
];

function SlantedSunArt() {
  return (
    <Box component="svg" width="100%" height="100%" viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="320" height="320" fill="var(--paper-100)" />
      <rect x="36" y="36" width="248" height="248" rx="8" fill="var(--paper-0)" stroke="color-mix(in srgb, var(--ink-400) 35%, var(--paper-0))" strokeWidth="10" />
      <rect x="52" y="52" width="216" height="216" fill="color-mix(in srgb, var(--ink-900) 8%, var(--paper-0))" />
      <circle cx="168" cy="118" r="42" fill="var(--yellow-500)" />
      <path d="M52 168c28-22 52-10 76 8s48 28 76 6 48-18 64-4v98H52V168Z" fill="color-mix(in srgb, var(--ink-700) 55%, var(--yellow-100))" />
      <path d="M52 198c34-18 58 4 86 18s56 10 78-8 42-12 52 2v58H52V198Z" fill="color-mix(in srgb, var(--ink-900) 45%, var(--yellow-400))" />
      <path d="M52 228c40-14 70 8 104 4s62-20 90-6v42H52v-40Z" fill="var(--ink-900)" opacity="0.85" />
    </Box>
  );
}

function RestlessGardenArt() {
  return (
    <Box component="svg" width="100%" height="100%" viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="320" height="320" fill="var(--paper-100)" />
      <ellipse cx="168" cy="178" rx="108" ry="96" fill="color-mix(in srgb, var(--yellow-100) 70%, var(--paper-0))" />
      <path d="M168 70c18 28 18 54 0 86-18-32-18-58 0-86Z" fill="var(--yellow-500)" />
      <path d="M168 70c-22 24-46 34-78 40 28 10 54 28 78 56 24-28 50-46 78-56-32-6-56-16-78-40Z" fill="var(--yellow-600)" />
      <path d="M90 150c30 2 52 18 78 48-36 8-64 28-86 58-8-38 0-74 8-106Z" fill="color-mix(in srgb, var(--ink-900) 70%, var(--yellow-400))" />
      <path d="M246 150c-30 2-52 18-78 48 36 8 64 28 86 58 8-38 0-74-8-106Z" fill="color-mix(in srgb, var(--ink-700) 55%, var(--yellow-100))" />
      <circle cx="168" cy="168" r="28" fill="var(--ink-900)" />
      <circle cx="168" cy="168" r="14" fill="var(--yellow-400)" />
      <path d="M156 210c8 34 16 48 12 72M180 210c-6 34-10 50-4 72" stroke="var(--ink-700)" strokeWidth="8" strokeLinecap="round" fill="none" />
    </Box>
  );
}

function MidnightCatArt() {
  return (
    <Box component="svg" width="100%" height="100%" viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="320" height="320" fill="var(--ink-900)" />
      <circle cx="70" cy="64" r="2.5" fill="var(--yellow-400)" />
      <circle cx="250" cy="88" r="2" fill="var(--yellow-400)" />
      <circle cx="280" cy="48" r="1.8" fill="var(--paper-0)" opacity="0.7" />
      <circle cx="48" cy="140" r="1.6" fill="var(--paper-0)" opacity="0.55" />
      <path d="M248 56c8 2 12 8 10 16-8-2-12-8-10-16Z" fill="var(--yellow-400)" />
      <path d="M86 210c10-40 30-70 54-70s44 30 54 70c8 28-8 54-54 54s-62-26-54-54Z" fill="var(--ink-700)" />
      <path d="M118 148 104 104l28 22Z" fill="var(--ink-700)" />
      <path d="M202 148l14-44-28 22Z" fill="var(--ink-700)" />
      <circle cx="146" cy="188" r="5" fill="var(--yellow-400)" />
      <circle cx="178" cy="188" r="5" fill="var(--yellow-400)" />
      <path d="M156 206h12l-6 8Z" fill="var(--yellow-500)" />
      <path d="M70 250c24-28 48-22 74-8 20-30 48-40 76-20 18-18 40-16 60 2" stroke="var(--yellow-600)" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.85" />
      <path d="M92 268c18-10 34-8 50 2M210 272c16-12 34-10 52 4" stroke="var(--yellow-400)" strokeWidth="2" fill="none" strokeLinecap="round" opacity="0.7" />
    </Box>
  );
}

function GoldenWingsArt() {
  return (
    <Box component="svg" width="100%" height="100%" viewBox="0 0 320 320" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <rect width="320" height="320" fill="var(--paper-0)" />
      <circle cx="160" cy="160" r="118" fill="var(--yellow-100)" />
      <path
        d="M160 88c-10 28-10 52 0 88 10-36 10-60 0-88Z"
        fill="var(--ink-900)"
      />
      <path
        d="M160 110c-36 8-72 4-98-18 18 42 42 70 98 86-56 16-80 44-98 86 26-22 62-26 98-18-10-28-10-52 0-88Z"
        fill="var(--yellow-500)"
      />
      <path
        d="M160 110c36 8 72 4 98-18-18 42-42 70-98 86 56 16 80 44 98 86-26-22-62-26-98-18 10-28 10-52 0-88Z"
        fill="var(--yellow-600)"
      />
      <path
        d="M160 128c-22 6-42 4-58-10 12 26 26 42 58 52-32 10-46 26-58 52 16-14 36-16 58-10-6-18-6-32 0-52Z"
        fill="var(--yellow-400)"
        opacity="0.9"
      />
      <path
        d="M160 128c22 6 42 4 58-10-12 26-26 42-58 52 32 10 46 26 58 52-16-14-36-16-58-10 6-18 6-32 0-52Z"
        fill="color-mix(in srgb, var(--ink-900) 25%, var(--yellow-500))"
        opacity="0.85"
      />
      <circle cx="160" cy="156" r="8" fill="var(--ink-900)" />
    </Box>
  );
}

function DesignArt({ id }: { id: DesignId }) {
  if (id === "slantedSun") return <SlantedSunArt />;
  if (id === "restlessGarden") return <RestlessGardenArt />;
  if (id === "midnightCat") return <MidnightCatArt />;
  return <GoldenWingsArt />;
}

function MiniPrint({ id }: { id: DesignId }) {
  if (id === "slantedSun") {
    return (
      <Box component="svg" width="70%" height="70%" viewBox="0 0 64 64" aria-hidden>
        <circle cx="34" cy="22" r="10" fill="var(--yellow-500)" />
        <path d="M8 34c8-6 14-2 20 4s12 8 18 2 10-4 14 0v18H8V34Z" fill="color-mix(in srgb, var(--ink-700) 50%, var(--yellow-100))" />
        <path d="M8 42c10-4 16 2 24 4s16 0 24-4v14H8V42Z" fill="var(--ink-900)" opacity="0.8" />
      </Box>
    );
  }
  if (id === "restlessGarden") {
    return (
      <Box component="svg" width="70%" height="70%" viewBox="0 0 64 64" aria-hidden>
        <path d="M32 10c6 10 6 18 0 28-6-10-6-18 0-28Z" fill="var(--yellow-500)" />
        <path d="M32 12c-8 8-16 12-26 14 10 4 18 10 26 20 8-10 16-16 26-20-10-2-18-6-26-14Z" fill="var(--yellow-600)" />
        <circle cx="32" cy="32" r="7" fill="var(--ink-900)" />
      </Box>
    );
  }
  if (id === "midnightCat") {
    return (
      <Box component="svg" width="62%" height="62%" viewBox="0 0 64 64" aria-hidden>
        <rect width="64" height="64" rx="8" fill="var(--ink-900)" />
        <path d="M32 16c8 0 14 10 14 22 0 10-4 18-14 18S18 48 18 38c0-12 6-22 14-22Z" fill="var(--ink-700)" />
        <circle cx="26" cy="34" r="2.2" fill="var(--yellow-400)" />
        <circle cx="38" cy="34" r="2.2" fill="var(--yellow-400)" />
        <circle cx="48" cy="14" r="1.4" fill="var(--yellow-400)" />
      </Box>
    );
  }
  return (
    <Box component="svg" width="70%" height="70%" viewBox="0 0 64 64" aria-hidden>
      <path d="M32 14c-8 2-18 0-24-6 4 12 10 20 24 24-14 4-20 12-24 24 6-6 16-8 24-6-2-8-2-14 0-24Z" fill="var(--yellow-500)" />
      <path d="M32 14c8 2 18 0 24-6-4 12-10 20-24 24 14 4 20 12 24 24-6-6-16-8-24-6 2-8 2-14 0-24Z" fill="var(--yellow-600)" />
      <path d="M32 20c-2 8-2 14 0 24 2-10 2-16 0-24Z" fill="var(--ink-900)" />
    </Box>
  );
}

function ProductMockup({ kind, designId }: { kind: MockupKind; designId: DesignId }) {
  if (kind === "tshirt") {
    return (
      <Box sx={{ width: "72%", height: "78%", display: "grid", placeItems: "center", position: "relative" }}>
        <Box
          component="svg"
          width="100%"
          height="100%"
          viewBox="0 0 80 90"
          aria-hidden
          sx={{ position: "absolute", inset: 0 }}>
          <path
            d="M20 18 8 28l8 8 8-6v42h32V30l8 6 8-8-12-10c-4-8-12-12-20-12s-16 4-20 12Z"
            fill="var(--paper-0)"
            stroke="var(--line)"
            strokeWidth="1.5"
          />
        </Box>
        <Box sx={{ mt: "10%", width: "42%", height: "42%", display: "grid", placeItems: "center" }}>
          <MiniPrint id={designId} />
        </Box>
      </Box>
    );
  }

  if (kind === "tote") {
    return (
      <Box sx={{ width: "70%", height: "78%", display: "grid", placeItems: "center", position: "relative" }}>
        <Box
          component="svg"
          width="100%"
          height="100%"
          viewBox="0 0 80 90"
          aria-hidden
          sx={{ position: "absolute", inset: 0 }}>
          <path d="M28 22c0-8 6-14 12-14s12 6 12 14" fill="none" stroke="var(--ink-700)" strokeWidth="3" strokeLinecap="round" />
          <rect x="18" y="28" width="44" height="48" rx="6" fill="var(--paper-100)" stroke="var(--line)" strokeWidth="1.5" />
        </Box>
        <Box sx={{ mt: "18%", width: "40%", height: "40%", display: "grid", placeItems: "center" }}>
          <MiniPrint id={designId} />
        </Box>
      </Box>
    );
  }

  if (kind === "mug") {
    return (
      <Box sx={{ width: "72%", height: "78%", display: "grid", placeItems: "center", position: "relative" }}>
        <Box
          component="svg"
          width="100%"
          height="100%"
          viewBox="0 0 80 90"
          aria-hidden
          sx={{ position: "absolute", inset: 0 }}>
          <path d="M22 24h30v44c0 6-6 10-15 10s-15-4-15-10V24Z" fill="var(--paper-0)" stroke="var(--line)" strokeWidth="1.5" />
          <path d="M52 34h8c6 0 10 5 10 12s-4 12-10 12h-8" fill="none" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" />
        </Box>
        <Box sx={{ mr: "6%", width: "34%", height: "34%", display: "grid", placeItems: "center" }}>
          <MiniPrint id={designId} />
        </Box>
      </Box>
    );
  }

  if (kind === "phone") {
    return (
      <Box sx={{ width: "46%", height: "78%", display: "grid", placeItems: "center", position: "relative" }}>
        <Box
          component="svg"
          width="100%"
          height="100%"
          viewBox="0 0 56 96"
          aria-hidden
          sx={{ position: "absolute", inset: 0 }}>
          <rect x="6" y="4" width="44" height="88" rx="10" fill="var(--paper-0)" stroke="var(--line)" strokeWidth="1.5" />
          <rect x="20" y="10" width="16" height="4" rx="2" fill="var(--line)" />
        </Box>
        <Box sx={{ width: "58%", height: "42%", display: "grid", placeItems: "center" }}>
          <MiniPrint id={designId} />
        </Box>
      </Box>
    );
  }

  return (
    <Box sx={{ width: "78%", height: "70%", display: "grid", placeItems: "center", position: "relative" }}>
      <Box
        component="svg"
        width="100%"
        height="100%"
        viewBox="0 0 90 70"
        aria-hidden
        sx={{ position: "absolute", inset: 0 }}>
        <path
          d="M8 18c18-10 36-10 54 0l12 8v28c-20 8-40 8-60 0l-6-4V26l0-8Z"
          fill="var(--paper-0)"
          stroke="var(--line)"
          strokeWidth="1.5"
        />
      </Box>
      <Box sx={{ width: "42%", height: "48%", display: "grid", placeItems: "center" }}>
        <MiniPrint id={designId} />
      </Box>
    </Box>
  );
}

function DesignCard({
  item,
  index,
}: {
  item: DesignItem;
  index: number;
}) {
  const t = useTranslations("common.website.home.popularDesigns");

  return (
    <Box
      component={Link}
      href={PageUrls.Website.Collections}
      sx={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: radii.lg,
        boxShadow: softShadow,
        p: 1.1,
        textDecoration: "none",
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
      <Box
        role="img"
        aria-label={t(`items.${item.id}.imageAlt`)}
        sx={{
          position: "relative",
          borderRadius: radii.sm,
          overflow: "hidden",
          aspectRatio: "1 / 1",
          bgcolor: "var(--paper-100)",
        }}>
        <DesignArt id={item.id} />
        <Box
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
          {t(`items.${item.id}.tag`)}
        </Box>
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
          {t(`items.${item.id}.title`)}
        </Typography>
        <Typography
          sx={{
            m: 0,
            color: MUTED,
            fontWeight: 500,
            fontSize: 12,
            lineHeight: 1.45,
            flexShrink: 0,
            whiteSpace: "nowrap",
          }}>
          {t("artistCredit", { name: t(`items.${item.id}.artist`) })}
        </Typography>
      </Box>

      <Box
        sx={{
          display: "grid",
          gridTemplateColumns: "repeat(3, 1fr)",
          gap: 0.75,
          mt: "auto",
        }}>
        {item.mockups.map((mockup, i) => (
          <Box
            key={`${item.id}-${mockup.kind}-${i}`}
            sx={{
              aspectRatio: "1 / 1",
              borderRadius: radii.sm,
              bgcolor: mockup.tone,
              border: `1px solid ${BORDER}`,
              display: "grid",
              placeItems: "center",
              overflow: "hidden",
            }}
            aria-hidden>
            <ProductMockup kind={mockup.kind} designId={item.id} />
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default function PopularDesignsSection() {
  const t = useTranslations("common.website.home.popularDesigns");
  const theme = useTheme();
  const isRtl = theme.direction === "rtl";
  const ArrowIcon = isRtl ? KeyboardArrowLeftRoundedIcon : KeyboardArrowRightRoundedIcon;

  return (
    <Box
      component="section"
      sx={{
        py: { xs: 5, md: 7 },
        bgcolor: "var(--paper-0)",
      }}>
      <Section>
        <Box
          sx={{
            display: "flex",
            flexDirection: { xs: "column", md: "row" },
            alignItems: { xs: "stretch", md: "flex-end" },
            justifyContent: "space-between",
            gap: { xs: 2.5, md: 4 },
            mb: { xs: 3.5, md: 4.5 },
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
                fontSize: { xs: 22, sm: 26, md: 30 },
                lineHeight: 1.35,
                letterSpacing: "-0.02em",
              }}>
              {t("title")}
            </Typography>
            <Typography
              sx={{
                m: 0,
                mt: 1.25,
                maxWidth: 480,
                color: MUTED,
                fontSize: { xs: 13, md: 14 },
                lineHeight: 1.85,
                fontWeight: 500,
              }}>
              {t("description")}
            </Typography>
          </Box>

          <Button
            component={Link}
            href={PageUrls.Website.Collections}
            endIcon={<ArrowIcon sx={{ fontSize: 18 }} />}
            sx={{
              alignSelf: { xs: "flex-start", md: "flex-end" },
              flexShrink: 0,
              minHeight: 42,
              px: 2.25,
              borderRadius: radii.pill,
              bgcolor: WHITE,
              color: INK,
              border: `1px solid ${BORDER}`,
              boxShadow: softShadow,
              fontWeight: 700,
              fontSize: 13.5,
              textTransform: "none",
              gap: 0.5,
              "& .MuiButton-endIcon": { m: 0, marginInlineStart: 0.25 },
              "&:hover": {
                bgcolor: "var(--paper-100)",
                boxShadow: softShadow,
                borderColor: "var(--ink-400)",
              },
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
          {DESIGNS.map((item, index) => (
            <DesignCard key={item.id} item={item} index={index} />
          ))}
        </Box>

        <Box
          sx={{
            display: { xs: "block", lg: "none" },
            mx: -2.5,
            px: 2.5,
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
            {DESIGNS.map((item, index) => (
              <SwiperSlide key={item.id} style={{ width: 240 }}>
                <DesignCard item={item} index={index} />
              </SwiperSlide>
            ))}
          </Swiper>
        </Box>
      </Section>
    </Box>
  );
}
