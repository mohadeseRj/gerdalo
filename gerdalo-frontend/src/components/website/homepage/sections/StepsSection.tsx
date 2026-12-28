"use client";

import { Box, Stack, Typography } from "@mui/material";
import { Inventory2Outlined, DrawOutlined, StorefrontOutlined } from "@mui/icons-material";
import { useLocale, useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";

const icons = [Inventory2Outlined, DrawOutlined, StorefrontOutlined];

export default function StepsSection({ steps }: { steps?: string[] }) {
  const t = useTranslations("common.website.home.steps");
  const locale = useLocale();
  const items = steps ?? (t.raw("items") as string[]);
  return (
    <Section sx={{ py: { xs: 3, md: 5 } }}>
      <Box component="ol" aria-label={t("title")} sx={{ m: 0, p: 0, listStyle: "none", display: "grid", gap: { xs: 1.5, md: 2 },
        gridTemplateColumns: { xs: "minmax(0, 1fr)", md: "repeat(3, minmax(0, 1fr))" } }}>
        {items.map((step, index) => {
          const Icon = icons[index % icons.length];
          return <Stack component="li" key={index} direction="row" sx={{ alignItems: "center", gap: 1.5, p: 2,
            border: "1px solid var(--line)", borderRadius: "var(--radius-lg)", bgcolor: "var(--paper-0)", color: "var(--ink-900)" }}>
            <Box aria-hidden sx={{ display: "grid", placeItems: "center", width: 40, height: 40, flexShrink: 0,
              borderRadius: "var(--radius-pill)", bgcolor: "var(--yellow-100)" }}><Icon fontSize="small" /></Box>
            <Typography fontWeight={700}>{(index + 1).toLocaleString(locale === "fa" ? "fa-IR" : "en-US")}. {step}</Typography>
          </Stack>;
        })}
      </Box>
    </Section>
  );
}
