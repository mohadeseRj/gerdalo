"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import { useTranslations } from "next-intl";

export interface ImagePlaceholderProps {
  label: string;
  prompt: string;
  aspectRatio?: string;
  variant?: "dashboard" | "portrait" | "wide";
}

export default function ImagePlaceholder({
  label,
  prompt,
  aspectRatio = "4/3",
  variant = "dashboard",
}: ImagePlaceholderProps) {
  const t = useTranslations("common.website");
  return (
    <Box
      role="img"
      aria-label={label}
      sx={{
        width: "100%",
        aspectRatio,
        borderRadius: 3,
        overflow: "hidden",
        position: "relative",
        background:
          variant === "portrait"
            ? "linear-gradient(160deg, #fff9d6 0%, #ffe66e 60%, #f5efd6 100%)"
            : variant === "wide"
              ? "linear-gradient(135deg, #1f1b14 0%, #2a2410 50%, #1a1610 100%)"
              : "linear-gradient(145deg, #fffef5 0%, #fff9d6 40%, #f8f1e2 100%)",
        border: "1.5px dashed",
        borderColor: variant === "wide" ? "rgba(255,215,0,0.3)" : "rgba(255,215,0,0.25)",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 2,
        p: 4,
        textAlign: "center",
      }}>
      {variant === "dashboard" && (
        <Box
          sx={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(rgba(255,215,0,0.08) 1px, transparent 1px), linear-gradient(90deg, rgba(255,215,0,0.08) 1px, transparent 1px)",
            backgroundSize: "28px 28px",
            pointerEvents: "none",
          }}
        />
      )}
      <Box
        sx={{
          width: 52,
          height: 52,
          borderRadius: 2,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          bgcolor: variant === "wide" ? "rgba(255,215,0,0.15)" : "rgba(255,215,0,0.12)",
          position: "relative",
          zIndex: 1,
        }}>
        <ImageOutlinedIcon sx={{ fontSize: "1.5rem", color: variant === "wide" ? "#e6c200" : "primary.main", opacity: 0.7 }} />
      </Box>
      <Box sx={{ position: "relative", zIndex: 1 }}>
        <Typography
          sx={{
            fontWeight: 600,
            fontSize: "0.8125rem",
            color: variant === "wide" ? "rgba(255,255,255,0.7)" : "text.primary",
            mb: 0.75,
            letterSpacing: "-0.01em",
          }}>
          {label}
        </Typography>
        <Typography
          sx={{
            fontSize: "0.7rem",
            color: variant === "wide" ? "rgba(255,255,255,0.4)" : "text.secondary",
            lineHeight: 1.55,
            maxWidth: 300,
            fontStyle: "italic",
          }}>
          {t("aiImagePrompt", { prompt })}
        </Typography>
      </Box>
    </Box>
  );
}
