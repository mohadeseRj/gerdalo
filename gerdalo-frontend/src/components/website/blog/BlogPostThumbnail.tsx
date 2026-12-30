"use client";

import { useState } from "react";
import Box from "@mui/material/Box";
import type { SxProps, Theme } from "@mui/material/styles";
import ArticleOutlinedIcon from "@mui/icons-material/ArticleOutlined";
import { TEAL as FOREST } from "@/components/website/GerdaloUI";

export const BLOG_IMAGE_ASPECT = "16 / 9";

export const blogImageFillSx = {
  position: "absolute",
  inset: 0,
  width: "100%",
  height: "100% !important",
  maxWidth: "none",
  objectFit: "cover",
  objectPosition: "center",
  display: "block",
} as const;

export const blogImageFrameSx = {
  position: "relative",
  width: "100%",
  minWidth: 0,
  maxWidth: "100%",
  overflow: "hidden",
  bgcolor: "grey.100",
  lineHeight: 0,
  flexShrink: 0,
} as const;

const placeholderGradients = [
  "linear-gradient(135deg, var(--gerdalo-cream) 0%, var(--gerdalo-tag-4-bg) 55%, var(--gerdalo-page) 100%)",
  "linear-gradient(135deg, var(--gerdalo-tag-4-bg) 0%, var(--gerdalo-cream) 55%, var(--gerdalo-page) 100%)",
  "linear-gradient(135deg, var(--gerdalo-soft) 0%, var(--gerdalo-tag-4-bg) 55%, var(--gerdalo-page) 100%)",
  "linear-gradient(135deg, var(--gerdalo-tag-4-bg) 0%, var(--gerdalo-cream) 55%, var(--gerdalo-page) 100%)",
];

type BlogPostThumbnailProps = {
  title: string;
  imageUrl?: string | null;
  index?: number;
  aspectRatio?: string;
  radius?: number | string;
  sx?: SxProps<Theme>;
};

export function BlogPostThumbnail({
  title,
  imageUrl,
  index = 0,
  aspectRatio = BLOG_IMAGE_ASPECT,
  radius,
  sx,
}: BlogPostThumbnailProps) {
  // A picture that cannot be loaded gives way to the same placeholder as a post without one (F-034).
  const [broken, setBroken] = useState<string>();
  return (
    <Box
      sx={{
        ...blogImageFrameSx,
        ...(aspectRatio === BLOG_IMAGE_ASPECT
          ? { "&::before": { content: '""', display: "block", pt: "56.25%" } }
          : { aspectRatio }),
        borderRadius: radius,
        ...sx,
      }}>
      {imageUrl && broken !== imageUrl ? (
        <Box component="img" src={imageUrl} alt={title} loading="lazy" sx={blogImageFillSx}
          onError={() => setBroken(imageUrl)}
          // It may have failed before the page became interactive.
          ref={(img: HTMLImageElement | null) => { if (img?.complete && !img.naturalWidth) setBroken(imageUrl); }} />
      ) : (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            background: placeholderGradients[index % placeholderGradients.length],
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
          }}>
          <Box sx={{ position: "absolute", width: 120, height: 120, borderRadius: "50%", background: "rgba(255,115,0,0.08)", top: -36, right: -24 }} />
          <Box sx={{ position: "absolute", width: 88, height: 88, borderRadius: "50%", background: "rgba(83,121,52,0.1)", bottom: -28, left: -16 }} />
          <ArticleOutlinedIcon sx={{ fontSize: 40, color: FOREST, opacity: 0.22, position: "relative", zIndex: 1 }} />
        </Box>
      )}
    </Box>
  );
}
