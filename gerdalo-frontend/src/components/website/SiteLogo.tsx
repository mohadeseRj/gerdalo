"use client";

import { useTranslations } from "next-intl";

interface SiteLogoProps {
  imageHeight?: number;
  src?: string;
}

export default function SiteLogo({ imageHeight = 36 }: SiteLogoProps) {
  const t = useTranslations("common.app");

  return (
    <span
      role="img"
      aria-label={t("logoAlt")}
      style={{
        display: "inline-block",
        height: imageHeight,
        aspectRatio: "475.01 / 284.01",
        backgroundColor: "var(--yellow-500)",
        mask: "url(/images/gerdalo-mark.svg) center / contain no-repeat",
      }}
    />
  );
}
