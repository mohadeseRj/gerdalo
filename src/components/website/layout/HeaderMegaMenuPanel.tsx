"use client";

import React from "react";
import { Link } from "@/i18n/routing";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import ArrowBackIosNewIcon from "@mui/icons-material/ArrowBackIosNew";
import {
  BORDER,
  INK,
  MUTED,
  radii,
  softShadow,
  WHITE,
  YELLOW,
} from "@/components/website/GerdaloUI";
import type { HeaderMegaBanner, HeaderMenuCategory, HeaderMenuItem } from "./headerData";

type HeaderMegaMenuPanelProps = {
  open: boolean;
  onMouseEnter: () => void;
  onMouseLeave: () => void;
  categories?: HeaderMenuCategory[];
  links?: HeaderMenuItem[];
  viewAll: HeaderMenuItem;
  banner: HeaderMegaBanner;
  onNavigate: () => void;
};

function MegaLink({
  item,
  onNavigate,
  strong,
}: {
  item: HeaderMenuItem;
  onNavigate: () => void;
  strong?: boolean;
}) {
  return (
    <Box
      component={Link}
      href={item.href}
      onClick={onNavigate}
      sx={{
        display: "inline-flex",
        alignItems: "center",
        gap: 0.75,
        color: strong ? INK : MUTED,
        fontSize: strong ? 14 : 13.5,
        fontWeight: strong ? 700 : 500,
        textDecoration: "none",
        py: 0.45,
        transition: "color 0.18s ease",
        "&:hover": { color: INK },
      }}>
      {item.label}
      {strong && <ArrowBackIosNewIcon sx={{ fontSize: 11, color: YELLOW }} />}
    </Box>
  );
}

function MegaBanner({
  banner,
  onNavigate,
}: {
  banner: HeaderMegaBanner;
  onNavigate: () => void;
}) {
  return (
    <Box
      sx={{
        mt: 2.5,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 2,
        p: 2,
        borderRadius: radii.md,
        border: `1px solid ${BORDER}`,
        background: `linear-gradient(135deg, var(--paper-100) 0%, var(--yellow-100) 100%)`,
        overflow: "hidden",
      }}>
      <Box sx={{ minWidth: 0 }}>
        <Typography sx={{ color: INK, fontWeight: 800, fontSize: 15, mb: 1, lineHeight: 1.4 }}>
          {banner.title}
        </Typography>
        <Box
          component={Link}
          href={banner.ctaHref}
          onClick={onNavigate}
          sx={{
            display: "inline-flex",
            alignItems: "center",
            gap: 0.75,
            color: INK,
            fontWeight: 700,
            fontSize: 13.5,
            textDecoration: "none",
            transition: "color 0.18s ease",
            "&:hover": { color: "var(--yellow-700)" },
          }}>
          {banner.ctaLabel}
          <ArrowBackIosNewIcon sx={{ fontSize: 11, color: YELLOW }} />
        </Box>
      </Box>
      <Box
        aria-hidden
        sx={{
          width: 72,
          height: 72,
          flexShrink: 0,
          borderRadius: radii.sm,
          bgcolor: WHITE,
          border: `1px solid ${BORDER}`,
          backgroundImage: banner.imageSrc ? `url(${banner.imageSrc})` : undefined,
          backgroundSize: "cover",
          backgroundPosition: "center",
          boxShadow: softShadow,
        }}
      />
    </Box>
  );
}

export default function HeaderMegaMenuPanel({
  open,
  onMouseEnter,
  onMouseLeave,
  categories,
  links,
  viewAll,
  banner,
  onNavigate,
}: HeaderMegaMenuPanelProps) {
  return (
    <Box
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      sx={{
        position: "absolute",
        top: "calc(100% + 10px)",
        insetInlineStart: 0,
        minWidth: { md: 480, lg: categories?.length ? 720 : 360 },
        maxWidth: "min(920px, calc(100vw - 32px))",
        bgcolor: WHITE,
        border: `1px solid ${BORDER}`,
        borderRadius: radii.lg,
        boxShadow: softShadow,
        p: { md: 2.5, lg: 3 },
        opacity: open ? 1 : 0,
        visibility: open ? "visible" : "hidden",
        pointerEvents: open ? "auto" : "none",
        transform: open ? "translateY(0)" : "translateY(6px)",
        transition: "opacity 0.2s ease, visibility 0.2s ease, transform 0.2s ease",
        zIndex: 1200,
      }}>
      {categories && categories.length > 0 ? (
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: {
              md: `repeat(${Math.min(categories.length, 4)}, minmax(0, 1fr))`,
            },
            gap: 3,
          }}>
          {categories.map((category) => (
            <Box key={category.id}>
              <Typography
                sx={{
                  color: INK,
                  fontWeight: 800,
                  fontSize: 13,
                  mb: 1.25,
                }}>
                {category.title}
              </Typography>
              <Stack spacing={0.25} alignItems="flex-start">
                {category.items.map((item) => (
                  <MegaLink key={item.id} item={item} onNavigate={onNavigate} />
                ))}
              </Stack>
            </Box>
          ))}
        </Box>
      ) : (
        <Stack spacing={0.5} alignItems="flex-start">
          {(links ?? []).map((item) => (
            <MegaLink key={item.id} item={item} onNavigate={onNavigate} />
          ))}
        </Stack>
      )}

      <Box sx={{ mt: 2.25 }}>
        <MegaLink item={viewAll} onNavigate={onNavigate} strong />
      </Box>

      <MegaBanner banner={banner} onNavigate={onNavigate} />
    </Box>
  );
}
