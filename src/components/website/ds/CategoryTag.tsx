"use client";

import React from "react";
import Box from "@mui/material/Box";
import { Link } from "@/i18n/routing";
import { getCategoryTagColors, radii } from "@/components/website/GerdaloUI";

interface CategoryTagProps {
  label: string;
  seed?: number;
  href?: string;
}

/** Small colored label identifying a post category. */
export default function CategoryTag({ label, seed = 0, href }: CategoryTagProps) {
  const colors = getCategoryTagColors(seed);

  return (
    <Box
      component={href ? Link : "span"}
      href={href}
      sx={{
        display: "inline-block",
        bgcolor: colors.bg,
        color: colors.fg,
        fontSize: 11,
        fontWeight: 700,
        lineHeight: 1,
        px: 1.2,
        py: 0.7,
        borderRadius: radii.sm,
        textDecoration: "none",
        whiteSpace: "nowrap",
      }}>
      {label}
    </Box>
  );
}
