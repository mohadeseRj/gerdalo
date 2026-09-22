"use client";

import { useTranslations } from "next-intl";
import {
  DEFAULT_LOGO_SRC,
  LOGO_INTRINSIC_HEIGHT,
  LOGO_INTRINSIC_WIDTH,
} from "@/lib/branding";

interface SiteLogoProps {
  imageHeight?: number;
  src?: string;
}

export default function SiteLogo({ imageHeight = 36, src = DEFAULT_LOGO_SRC }: SiteLogoProps) {
  const t = useTranslations("common.app");
  const width = Math.round((imageHeight * LOGO_INTRINSIC_WIDTH) / LOGO_INTRINSIC_HEIGHT);

  return (
    <img
      src={src}
      alt={t("logoAlt")}
      width={width}
      height={imageHeight}
      decoding="async"
      style={{
        display: "block",
        height: imageHeight,
        width: "auto",
        maxWidth: "100%",
        objectFit: "contain",
      }}
    />
  );
}
