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
            ? "linear-gradient(160deg, #e2f2ed 0%, #b8dfd1 60%, #d0e8ff 100%)"
            : variant === "wide"
              ? "linear-gradient(135deg, #0f1a2e 0%, #0d2218 50%, #091825 100%)"
              : "linear-gradient(145deg, #f0f7f4 0%, #e4f0ea 40%, #edf3ff 100%)",
        border: "1.5px dashed",
        borderColor: variant === "wide" ? "rgba(63,149,116,0.3)" : "rgba(63,149,116,0.2)",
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
              "linear-gradient(rgba(63,149,116,0.07) 1px, transparent 1px), linear-gradient(90deg, rgba(63,149,116,0.07) 1px, transparent 1px)",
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
          bgcolor: variant === "wide" ? "rgba(63,149,116,0.15)" : "rgba(63,149,116,0.1)",
          position: "relative",
          zIndex: 1,
        }}>
        <ImageOutlinedIcon sx={{ fontSize: "1.5rem", color: variant === "wide" ? "#4da586" : "primary.main", opacity: 0.7 }} />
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
