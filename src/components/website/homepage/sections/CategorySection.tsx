"use client";

import { useEffect, useRef, useState } from "react";
import { Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { PageUrls } from "@/lib/pages";
import type { Category } from "@/services/productService";
import { useReducedMotion } from "../useReducedMotion";

export default function CategorySection({ categories }: { categories: Category[] }) {
  const t = useTranslations("common.website.home.categories");
  const rtl = useTheme().direction === "rtl";
  const reducedMotion = useReducedMotion();
  const viewport = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ previous: false, next: false });

  useEffect(() => {
    const rail = viewport.current;
    if (!rail) return;
    const update = () => {
      const offset = Math.abs(rail.scrollLeft);
      setEdges({ previous: offset > 1, next: offset + rail.clientWidth < rail.scrollWidth - 1 });
    };
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    Array.from(rail.children).forEach(item => observer.observe(item));
    rail.addEventListener("scroll", update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      rail.removeEventListener("scroll", update);
    };
  }, [categories, rtl]);

  const scroll = (step: number) => {
    const rail = viewport.current;
    if (!rail) return;
    rail.scrollBy({ left: step * (rtl ? -1 : 1) * rail.clientWidth * 0.8, behavior: reducedMotion ? "instant" : "smooth" });
  };

  if (!categories.length) return null;

  return (
    <Section sx={{ py: { xs: 3, md: 5 } }}>
      <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1, mb: 2 }}>
        <Typography id="home-categories-heading" component="h2" variant="h5" fontWeight={800}>{t("title")}</Typography>
        {(edges.previous || edges.next) && (
          <Stack direction="row">
            <IconButton aria-label={t("previous")} aria-controls="home-categories" disabled={!edges.previous} onClick={() => scroll(-1)}>
              {rtl ? <ChevronRight /> : <ChevronLeft />}
            </IconButton>
            <IconButton aria-label={t("next")} aria-controls="home-categories" disabled={!edges.next} onClick={() => scroll(1)}>
              {rtl ? <ChevronLeft /> : <ChevronRight />}
            </IconButton>
          </Stack>
        )}
      </Stack>
      <Box component="ul" id="home-categories" aria-labelledby="home-categories-heading" ref={viewport}
        sx={{ display: "flex", m: 0, py: 1, px: 0.5, gap: 1.5, listStyle: "none", overflowX: "auto",
          scrollSnapType: "inline proximity", scrollPaddingInline: theme => theme.spacing(0.5) }}>
        {categories.map(category => (
          <Box component="li" key={category.id} sx={{ flexShrink: 0, scrollSnapAlign: "start" }}>
            <Button component={Link} href={`${PageUrls.Website.Products}?category_id=${category.id}`}
              prefetch={false} variant="outlined" sx={{ minHeight: 44, px: 2.5, borderColor: "var(--line)", color: "var(--ink-900)", bgcolor: "var(--paper-100)" }}>
              {category.name}
            </Button>
          </Box>
        ))}
      </Box>
    </Section>
  );
}
