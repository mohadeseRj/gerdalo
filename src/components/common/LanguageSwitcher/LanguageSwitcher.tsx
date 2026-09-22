"use client";

import React, { useTransition } from "react";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter } from "@/i18n/routing";

type LanguageSwitcherProps = {
  variant?: "public" | "dashboard";
};

const LanguageSwitcher: React.FC<LanguageSwitcherProps> = ({ variant = "public" }) => {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const [isPending, startTransition] = useTransition();
  const t = useTranslations(variant === "public" ? "common.website.header" : "common.navbar.tooltips");
  const nextLocale = locale === "fa" ? "en" : "fa";
  const label = t("language");
  const isPublic = variant === "public";

  const switchLocale = () => {
    startTransition(() => {
      router.replace(pathname, { locale: nextLocale });
    });
  };

  return (
    <Tooltip title={label} arrow>
      <IconButton
        onClick={switchLocale}
        aria-label={label}
        color="inherit"
        size="small"
        disabled={isPending}
        sx={{
          width: 40,
          height: 40,
          fontSize: 13,
          fontWeight: 800,
          letterSpacing: 0.2,
          color: isPublic ? "var(--gerdalo-ink)" : "#fe7a36",
        }}>
        {t(`languages.${nextLocale}`)}
      </IconButton>
    </Tooltip>
  );
};

export default LanguageSwitcher;
