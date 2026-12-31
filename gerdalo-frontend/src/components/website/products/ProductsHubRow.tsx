"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { Box, Button, IconButton, Paper, Skeleton, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import { useTranslations } from "next-intl";
import { A11y, Mousewheel, Navigation } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";
import type { Swiper as SwiperInstance } from "swiper";
import { Link } from "@/i18n/routing";
import { SectionError } from "@/components/common/SectionFeedback";
import { useReducedMotion } from "@/components/website/homepage/useReducedMotion";

/** Last results per row, so returning with the browser "back" button keeps the page height. */
const cache = new Map<string, unknown[]>();

const slides = { xs: 2.25, md: 3, lg: 4 };
const spaceBetween = 12;

// Match Swiper's slide width on the first paint, before it sets inline widths.
const slideWidth = (count: number) => `calc((100% - ${(count - 1) * spaceBetween}px) / ${count})`;

const rowPosition = (key: string): number =>
  typeof window === "undefined" ? 0 : Number(window.history.state?.[key]) || 0;

type Props<T extends { id: number }> = {
  id: string;
  cacheKey: string;
  title: string;
  /** Without a destination the row has no "view all" link. */
  href?: string;
  load: (signal: AbortSignal) => Promise<T[]>;
  initial?: T[] | null;
  render: (item: T) => ReactNode;
  errorMessage: string;
  /** Text for an empty filtered result; without it an empty row is removed. */
  emptyMessage?: string;
  filters?: ReactNode;
  onEmpty?: (id: string, empty: boolean) => void;
};

export default function ProductsHubRow<T extends { id: number }>({
  id, cacheKey, title, href, load, initial, render, errorMessage, emptyMessage, filters, onEmpty,
}: Props<T>) {
  const t = useTranslations("common.productsHub");
  const catalog = useTranslations("common.products");
  const { direction } = useTheme();
  const reducedMotion = useReducedMotion();
  const [items, setItems] = useState<T[] | null | undefined>(() => initial ?? (cache.get(cacheKey) as T[] | undefined));
  const [retry, setRetry] = useState(0);
  const [near, setNear] = useState(false);
  const section = useRef<HTMLDivElement>(null);
  const swiper = useRef<SwiperInstance | null>(null);
  const loader = useRef(load);
  loader.current = load;

  useEffect(() => {
    if (!section.current) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) setNear(true); }, { rootMargin: "300px" });
    observer.observe(section.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (initial && !retry) {
      cache.set(cacheKey, initial);
      setItems(initial);
      return;
    }
    setItems(cache.get(cacheKey) as T[] | undefined);
    if (!near && !retry) return;
    const request = new AbortController();
    loader.current(request.signal)
      .then(result => {
        if (request.signal.aborted) return;
        cache.set(cacheKey, result);
        setItems(result);
      })
      // Content already on screen stays there when a refresh fails.
      .catch(() => { if (!request.signal.aborted) setItems(current => current ?? null); });
    return () => request.abort();
  }, [cacheKey, near, retry, initial]);

  const empty = items?.length === 0 && !emptyMessage;
  useEffect(() => { onEmpty?.(id, empty); }, [id, empty, onEmpty]);

  const save = useCallback((instance: SwiperInstance) => {
    window.history.replaceState({ ...window.history.state, [cacheKey]: instance.activeIndex }, "");
  }, [cacheKey]);

  if (empty) return null;

  const PreviousIcon = direction === "rtl" ? ChevronRight : ChevronLeft;
  const NextIcon = direction === "rtl" ? ChevronLeft : ChevronRight;
  const heading = `${id}-heading`;
  const rail = `${id}-rail`;
  const previous = `${id}-previous`;
  const next = `${id}-next`;
  const ready = !!items?.length;

  return (
    <Paper ref={section} id={id} component="section" aria-labelledby={heading} variant="outlined" sx={{
      minWidth: 0, p: { xs: 1.5, sm: 2.5, lg: 3 }, borderRadius: "var(--radius-lg)",
      borderColor: "var(--line)", bgcolor: "background.paper", scrollMarginTop: 90,
    }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
        <Typography id={heading} component="h2" fontWeight={800} sx={{ fontSize: { xs: "1.1rem", md: "1.4rem" } }}>
          {href ? <Link href={href} prefetch={false} style={{ color: "inherit", textDecoration: "none" }}>{title}</Link> : title}
        </Typography>
        {href && <Button component={Link} href={href} prefetch={false} aria-label={t("viewSection", { section: title })}
          variant="soft" sx={{ minHeight: 44, whiteSpace: "nowrap", px: { xs: 1, sm: 1.75 } }}>
          {t("viewAll")}
        </Button>}
      </Stack>
      {filters}
      <Box id={rail}
        onKeyDown={event => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          const forward = (event.key === "ArrowLeft") === (direction === "rtl");
          if (forward) swiper.current?.slideNext();
          else swiper.current?.slidePrev();
        }}
        sx={{
          minWidth: 0,
          position: "relative",
          px: { xs: 0, sm: 2 },
          "& > .MuiIconButton-root": {
            display: { xs: "none", sm: ready ? "inline-flex" : "none" },
            position: "absolute", top: "50%", zIndex: 2, transform: "translateY(-50%)",
            width: 44, height: 44, bgcolor: "background.paper", color: "text.primary",
            border: "1px solid var(--line)", boxShadow: "var(--shadow-card)",
            "&:hover": { bgcolor: "var(--paper-100)" },
            "&.Mui-disabled, &.swiper-button-disabled": {
              bgcolor: "background.paper", color: "text.disabled", pointerEvents: "none", boxShadow: "none",
            },
            "&.hub-carousel-locked": { display: "none" },
          },
          "@media (scripting: none)": { "& button[aria-controls]": { display: "none" } },
          "& .swiper-slide": { height: "auto" },
          "& .swiper:not(.swiper-initialized) .swiper-slide": {
            // Swiper sets width: 100% outside the MUI cascade layer.
            flexBasis: { xs: slideWidth(slides.xs), md: slideWidth(slides.md), lg: slideWidth(slides.lg) },
            marginInlineEnd: `${spaceBetween}px`,
          },
          "& .swiper": { py: 0.5 },
        }}>
        <IconButton id={previous} aria-label={t("previous")} aria-controls={rail} sx={{ insetInlineStart: "-8px" }}>
          <PreviousIcon fontSize="small" />
        </IconButton>
        <IconButton id={next} aria-label={t("next")} aria-controls={rail} sx={{ insetInlineEnd: "-8px" }}>
          <NextIcon fontSize="small" />
        </IconButton>
        {items === undefined ? (
          <Stack direction="row" role="status" aria-label={catalog("loading")} sx={{ gap: 1.5, "@media (scripting: none)": { display: "none" } }}>
            {[0, 1, 2, 3].map(index => <Skeleton key={index} variant="rounded" height={220}
              sx={{ flex: 1, display: { xs: index > 1 ? "none" : "block", sm: "block" } }} />)}
          </Stack>
        ) : items === null ? (
          <SectionError message={errorMessage} retryLabel={catalog("retry")}
            retry={() => { setItems(undefined); setRetry(value => value + 1); }} />
        ) : !items.length ? (
          <Typography role="status" color="text.secondary" sx={{ py: 2, px: 0.5 }}>{emptyMessage}</Typography>
        ) : (
          <Swiper
            key={`${direction}-${cacheKey}`}
            dir={direction}
            modules={[Navigation, A11y, Mousewheel]}
            slidesPerView={slides.xs}
            breakpoints={{ 600: { slidesPerView: slides.md }, 1200: { slidesPerView: slides.lg } }}
            spaceBetween={spaceBetween}
            speed={reducedMotion ? 0 : 300}
            watchOverflow
            mousewheel={{ forceToAxis: true }}
            initialSlide={rowPosition(cacheKey)}
            onSwiper={instance => { swiper.current = instance; }}
            onSlideChange={save}
            navigation={{
              prevEl: `#${previous}`, nextEl: `#${next}`, addIcons: false, lockClass: "hub-carousel-locked",
            }}
            a11y={{ prevSlideMessage: t("previous"), nextSlideMessage: t("next") }}>
            {items.map(item => <SwiperSlide key={item.id}>{render(item)}</SwiperSlide>)}
          </Swiper>
        )}
      </Box>
    </Paper>
  );
}
