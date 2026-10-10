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
  const mark = Math.max(8, Math.round(imageHeight * 0.28));

  return (
    <span
      aria-label={brand}
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: Math.round(imageHeight * 0.22),
        height: imageHeight,
        direction: "ltr",
        fontFamily: "var(--fontFamily)",
        fontSize,
        fontWeight: 800,
        letterSpacing: "-0.02em",
        color: "var(--ink-900)",
        whiteSpace: "nowrap",
        userSelect: "none",
        lineHeight: 1,
      }}>
      <span
        aria-hidden
        style={{
          width: mark,
          height: mark,
          background: "var(--yellow-500)",
          borderRadius: 2,
          transform: "rotate(45deg)",
          flexShrink: 0,
        }}
      />
      {brand}
    </span>
  );
}
