"use client";

import React from "react";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import { useTranslations } from "next-intl";

interface SEOHelperChecklistProps {
  seoTitle: string;
  metaDescription: string;
  pageTitle?: string;
  content?: string;
}

type ItemStatus = "good" | "ok" | "bad";

interface ChecklistItem {
  label: string;
  detail: string;
  status: ItemStatus;
}

const STATUS_COLORS: Record<ItemStatus, "success" | "warning" | "error"> = {
  good: "success",
  ok: "warning",
  bad: "error",
};

function getTextWordCount(text: string): number {
  const clean = text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return clean ? clean.split(" ").filter(Boolean).length : 0;
}

function getLengthStatus(length: number, recommendedMin: number, recommendedMax: number): ItemStatus {
  if (length >= recommendedMin && length <= recommendedMax) return "good";
  if ((length >= Math.max(1, recommendedMin - 10) && length < recommendedMin) || (length > recommendedMax && length <= recommendedMax + 20)) {
    return "ok";
  }
  return "bad";
}

export function SEOHelperChecklist({ seoTitle, metaDescription, pageTitle, content }: SEOHelperChecklistProps) {
  const t = useTranslations("common.dashboard");
  const seoTitleLength = seoTitle.trim().length;
  const metaDescriptionLength = metaDescription.trim().length;
  const pageTitleLength = pageTitle?.trim().length ?? 0;
  const contentWordCount = content ? getTextWordCount(content) : 0;

  const items: ChecklistItem[] = [
    {
      label: t("seo.titleLength"),
      detail: t("seo.charactersRecommended", { count: seoTitleLength, range: "50–60" }),
      status: getLengthStatus(seoTitleLength, 50, 60),
    },
    {
      label: t("seo.metaDescriptionLength"),
      detail: t("seo.charactersRecommended", { count: metaDescriptionLength, range: "120–156" }),
      status: getLengthStatus(metaDescriptionLength, 120, 156),
    },
  ];

  if (pageTitle !== undefined) {
    items.push({
      label: t("seo.postTitleLength"),
      detail: t("seo.charactersRecommended", { count: pageTitleLength, range: "40–60" }),
      status: getLengthStatus(pageTitleLength, 40, 60),
    });
  }

  if (content !== undefined) {
    items.push({
      label: t("seo.contentLength"),
      detail: t("seo.wordsRecommended", { count: contentWordCount, minimum: 300, ideal: "900+" }),
      status: contentWordCount >= 900 ? "good" : contentWordCount >= 300 ? "ok" : "bad",
    });
  }

  return (
    <Box
      sx={{
        border: "1px solid",
        borderColor: "divider",
        borderRadius: 1.5,
        p: 2,
        bgcolor: "grey.50",
      }}
    >
      <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1.5 }}>
        {t("seo.helper")}
      </Typography>
      <Stack spacing={1.2}>
        {items.map((item) => (
          <Box key={item.label} sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 1.5 }}>
            <Box sx={{ minWidth: 0 }}>
              <Typography variant="body2" sx={{ fontWeight: 600 }}>
                {item.label}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {item.detail}
              </Typography>
            </Box>
            <Chip size="small" color={STATUS_COLORS[item.status]} label={t(`seo.status.${item.status}`)} />
          </Box>
        ))}
      </Stack>
    </Box>
  );
}
