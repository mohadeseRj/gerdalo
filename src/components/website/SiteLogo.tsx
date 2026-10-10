"use client";

import { useTranslations } from "next-intl";

interface SiteLogoProps {
  imageHeight?: number;
  src?: string;
}

export default function SiteLogo({ imageHeight = 36 }: SiteLogoProps) {
  const t = useTranslations("common.app");
  const brand = t("logoAlt");
  const fontSize = Math.round(imageHeight * 0.72);

  return (
    <span
      aria-label={brand}
      style={{
        display: "inline-block",
        height: imageHeight,
        lineHeight: `${imageHeight}px`,
        fontFamily: "var(--fontFamily)",
        fontSize,
        fontWeight: 800,
        letterSpacing: "-0.02em",
        color: "var(--ink-900)",
        whiteSpace: "nowrap",
        userSelect: "none",
      }}>
      {brand}
    </span>
  );
}
