"use client";

import { useEffect, useRef, useState } from "react";
import { Box, IconButton, Stack, Typography } from "@mui/material";
import { useTheme } from "@mui/material/styles";
import ChevronLeft from "@mui/icons-material/ChevronLeft";
import ChevronRight from "@mui/icons-material/ChevronRight";
import { useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";
import { HubCategoryCard } from "@/components/website/products/ProductsHubCards";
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
        sx={{ display: "flex", m: 0, py: 2, px: 1, gap: 1.5, listStyle: "none", overflowX: "auto",
          scrollSnapType: "inline proximity", scrollPaddingInline: theme => theme.spacing(1) }}>
        {categories.map(category => (
          <Box component="li" key={category.id} sx={{ flexShrink: 0, minWidth: 0, scrollSnapAlign: "start",
            flexBasis: { xs: "calc((100% - 12px) / 2)", sm: "calc((100% - 36px) / 4)", md: "calc((100% - 60px) / 6)" } }}>
            <HubCategoryCard category={category} />
          </Box>
        ))}
      </Box>
    </Section>
  );
}
