"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import ArrowBack from "@mui/icons-material/ArrowBack";
import ArrowForward from "@mui/icons-material/ArrowForward";
import styles from "./ProductsHub.module.css";
import cardStyles from "./ProductCard.module.css";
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

const defaultSlides = { xs: 2.25, md: 3, lg: 4 };
const defaultSpacing = 12;

// Match Swiper's slide width on the first paint, before it sets inline widths.
const slideWidth = (count: number, spaceBetween: number) => `calc((100% - ${(count - 1) * spaceBetween}px) / ${count})`;

const rowPosition = (key: string): number =>
  typeof window === "undefined" ? 0 : Number(window.history.state?.[key]) || 0;

type Props<T extends { id: number }> = {
  id: string;
  cacheKey: string;
  title: string;
  hub?: boolean;
  /** Display the full collection in the product detail grid. */
  grid?: boolean;
  categories?: boolean;
  subtitle?: string;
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
  id, cacheKey, title, href, load, initial, render, errorMessage, emptyMessage, filters, onEmpty, hub, grid, categories, subtitle,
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
  const slides = categories ? { xs: 2, md: 4, lg: 6 } : hub ? { xs: 2, md: 3, lg: 4 } : defaultSlides;
  const desktop = hub ? 900 : 1200;
  const spacing = hub && !categories ? 18 : defaultSpacing;
  const Arrow = direction === "rtl" ? ArrowBack : ArrowForward;

  return (
    <Paper ref={section} id={id} component="section" aria-labelledby={heading} variant="outlined" sx={{
      minWidth: 0, p: hub || grid ? 0 : { xs: 1.5, sm: 2.5, lg: 3 }, borderRadius: "var(--radius-lg)",
      border: hub || grid ? "none" : undefined, borderColor: "var(--line)", bgcolor: hub || grid ? "transparent" : "background.paper", scrollMarginTop: 90,
    }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 1, mb: 1.5 }}>
        <Box sx={{ minWidth: 0 }}>
          <Typography id={heading} component="h2" fontWeight={800} sx={{ fontSize: { xs: "1.1rem", md: "1.4rem" } }}>
            {href ? <Link href={href} prefetch={false} style={{ color: "inherit", textDecoration: "none" }}>{title}</Link> : title}
          </Typography>
          {subtitle && <Typography className={styles.subtitle} variant="body2">{subtitle}</Typography>}
        </Box>
        {href && <Button component={Link} href={href} prefetch={false} aria-label={t("viewSection", { section: title })}
          variant="soft" className={hub || grid ? styles.viewAll : undefined} sx={{ minHeight: 44, ...(grid && { bgcolor: "color-mix(in srgb, var(--directory-accent) 18%, transparent)" }), whiteSpace: "nowrap", px: { xs: 1, sm: 1.75 } }}>
          {t("viewAll")}
          {hub && <Arrow aria-hidden fontSize="small" />}
        </Button>}
      </Stack>
      {filters}
      {grid && items ? <Box sx={{
        display: 'grid', gap: 2, gridAutoRows: '1fr', gridTemplateColumns: {
          xs: 'repeat(2,minmax(0,1fr))', sm: 'repeat(3,minmax(0,1fr))', lg: 'repeat(4,minmax(0,1fr))',
        },
        '@media (max-width: 359px)': { gridTemplateColumns: 'minmax(0,1fr)' },
      }}>
        {items.map((item, index) => <Box key={index} sx={{ minWidth: 0 }}>{render(item)}</Box>)}
      </Box> : <Box id={rail}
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
          px: hub ? 0 : { xs: 0, sm: 2 },
          "& > .MuiIconButton-root": {
            display: { xs: hub && ready ? "inline-flex" : "none", sm: ready ? "inline-flex" : "none" },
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
            flexBasis: hub
              ? { xs: slideWidth(slides.xs, spacing), sm: slideWidth(slides.md, spacing), md: slideWidth(slides.lg, spacing) }
              : { xs: slideWidth(slides.xs, spacing), md: slideWidth(slides.md, spacing), lg: slideWidth(slides.lg, spacing) },
            marginInlineEnd: `${spacing}px`,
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
            {Array.from({ length: slides.lg }, (_, index) => <Skeleton key={index} variant="rounded" height={hub ? (categories ? 140 : 260) : 220}
              sx={{ flex: 1, display: hub
                ? { xs: index >= 2 ? "none" : "block", sm: index >= slides.md ? "none" : "block", md: "block" }
                : { xs: index >= 2 ? "none" : "block", sm: "block" } }} />)}
          </Stack>
        ) : items === null ? (
          <SectionError message={errorMessage} retryLabel={catalog("retry")}
            retry={() => { setItems(undefined); setRetry(value => value + 1); }} />
        ) : !items.length ? (
          <Typography role="status" color="text.secondary" sx={{ py: 2, px: 0.5 }}>{emptyMessage}</Typography>
        ) : (
          <Swiper
            className={cardStyles.rail}
            key={`${direction}-${cacheKey}`}
            dir={direction}
            modules={[Navigation, A11y, Mousewheel]}
            slidesPerView={slides.xs}
            breakpoints={{ 600: { slidesPerView: slides.md }, [desktop]: { slidesPerView: slides.lg } }}
            spaceBetween={spacing}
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
      </Box>}
    </Paper>
  );
}
