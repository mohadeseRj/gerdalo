"use client";

import React, { useMemo } from "react";
import Box from "@mui/material/Box";
import Breadcrumbs from "@mui/material/Breadcrumbs";
import Typography from "@mui/material/Typography";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import { Link } from "@/i18n/routing";
import { useLocale, useTranslations } from "next-intl";
import { PageUrls } from "@/lib/pages";
import { buildBreadcrumbListJsonLd, type BreadcrumbItem } from "@/lib/breadcrumb-schema";
import { serializeJsonLd } from "@/lib/json-ld";

type WebsiteBreadcrumbsProps = {
  items: BreadcrumbItem[];
};

export default function WebsiteBreadcrumbs({ items }: WebsiteBreadcrumbsProps) {
  const t = useTranslations("common.website.header");
  const labels = useTranslations("common.interfaceLabels");
  const locale = useLocale();

  const crumbs = useMemo<BreadcrumbItem[]>(() => {
    const rest = items.filter((item) => item.label?.trim());
    return [{ label: t("home"), href: PageUrls.Website.Home }, ...rest];
  }, [items, t]);

  const jsonLd = useMemo(() => buildBreadcrumbListJsonLd(locale, crumbs), [crumbs, locale]);

  if (crumbs.length < 1) return null;

  return (
    <Box sx={{ mb: 2 }}>
      {jsonLd ? (
        <script
          type="application/ld+json"
          // eslint-disable-next-line react/no-danger
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      ) : null}
      <Breadcrumbs
        separator={
          <NavigateNextIcon
            sx={{
              fontSize: 18,
              color: "text.disabled",
              transform: (theme) => (theme.direction === "rtl" ? "scaleX(-1)" : "none"),
            }}
          />
        }
        aria-label={labels("breadcrumb")}
      >
        {crumbs.map((item, index) => {
          const isLast = index === crumbs.length - 1;
          if (isLast || !item.href) {
            return (
              <Typography key={`${item.label}-${index}`} sx={{ fontSize: "0.875rem", fontWeight: 600, color: "text.primary" }}>
                {item.label}
              </Typography>
            );
          }
          return (
            <Typography
              key={`${item.label}-${index}`}
              component={Link}
              href={item.href}
              sx={{
                fontSize: "0.875rem",
                fontWeight: 500,
                color: "text.secondary",
                textDecoration: "none",
                "&:hover": { color: "primary.main" },
              }}
            >
              {item.label}
            </Typography>
          );
        })}
      </Breadcrumbs>
    </Box>
  );
}
