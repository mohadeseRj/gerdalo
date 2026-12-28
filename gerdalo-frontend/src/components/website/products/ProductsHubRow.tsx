"use client";

import type { ReactNode } from "react";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { Box, Button, IconButton, Paper, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { A11y, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import { Link } from "@/i18n/routing";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";

type Props = {
  id: string;
  title: string;
  href: string;
  slides: ReactNode[];
  size?: "compact" | "design" | "product";
  filters?: ReactNode;
  status?: ReactNode;
  slideSet?: string;
};

const slideGap = 12;
const halfRailWidth = `calc((100% - ${slideGap}px) / 2)`;
const slideWidths = {
  compact: { xs: "7.5rem", sm: "8.25rem", lg: "9rem" },
  design: { xs: "8rem", sm: `min(10rem, ${halfRailWidth})`, lg: "11rem" },
  product: { xs: "8rem", sm: `min(9.5rem, ${halfRailWidth})`, lg: "10rem" },
};

export default function ProductsHubRow({
  id, title, href, slides, size = "product", filters, status, slideSet,
}: Props) {
  const t = useTranslations("common.productsHub");
  const { direction } = useTheme();
  const reducedMotion = useReducedMotion();
  const PreviousIcon = direction === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = direction === "rtl" ? ChevronLeft : ChevronRight;
  const heading = `${id}-heading`;
  const rail = `${id}-rail`;
  const previous = `${id}-previous`;
  const next = `${id}-next`;
  const unavailable = !slides.length;

  return (
    <Paper component="section" aria-labelledby={heading} variant="outlined" sx={{
      minWidth: 0, p: { xs: 1.5, sm: 2.5, lg: 3 }, borderRadius: "var(--radius-lg)",
      borderColor: "var(--line)", bgcolor: "background.paper",
    }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
        <Typography id={heading} component="h2" fontWeight={800} sx={{ fontSize: { xs: "1.1rem", md: "1.4rem" } }}>
          <Link href={href} prefetch={false} style={{ color: "inherit", textDecoration: "none" }}>{title}</Link>
        </Typography>
        <Button component={Link} href={href} prefetch={false} aria-label={t("viewSection", { section: title })}
          variant="soft" sx={{ minHeight: 44, whiteSpace: "nowrap", px: { xs: 1, sm: 1.75 } }}>
          {t("viewAll")}
        </Button>
      </Stack>
      {filters}
      <Box id={rail} sx={{
        minWidth: 0,
        position: "relative",
        px: unavailable ? 5 : { xs: 1.5, sm: 2 },
        "& > .MuiIconButton-root": {
          position: "absolute", top: "50%", zIndex: 2, transform: "translateY(-50%)",
          width: 44, height: 44, bgcolor: "background.paper", color: "text.primary",
          border: "1px solid var(--line)", boxShadow: "var(--shadow-card)",
          "&:hover": { bgcolor: "var(--paper-100)" },
          "&.Mui-disabled, &.swiper-button-disabled, &.hub-carousel-locked": {
            bgcolor: "background.paper", color: "text.disabled", pointerEvents: "none", boxShadow: "none",
          },
        },
        "& .swiper-slide": { maxWidth: slideWidths[size], height: "auto" },
        "& .swiper": { py: 0.5 },
      }}>
        <IconButton id={previous} disabled={unavailable} aria-label={t("previous")} aria-controls={rail}
          sx={{ insetInlineStart: "-8px" }}>
          <PreviousIcon fontSize="small" />
        </IconButton>
        <IconButton id={next} disabled={unavailable} aria-label={t("next")} aria-controls={rail}
          sx={{ insetInlineEnd: "-8px" }}>
          <NextIcon fontSize="small" />
        </IconButton>
        {unavailable ? status : (
          <Swiper
            key={`${direction}-${slideSet ?? ""}`}
            dir={direction}
            modules={[Navigation, A11y]}
            slidesPerView="auto"
            spaceBetween={slideGap}
            speed={reducedMotion ? 0 : 300}
            watchOverflow
            navigation={{
              prevEl: `#${previous}`, nextEl: `#${next}`, addIcons: false, lockClass: "hub-carousel-locked",
            }}
            a11y={{ prevSlideMessage: t("previous"), nextSlideMessage: t("next") }}>
            {slides}
          </Swiper>
        )}
      </Box>
    </Paper>
  );
}
