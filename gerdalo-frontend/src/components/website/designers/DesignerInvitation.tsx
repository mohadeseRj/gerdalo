"use client";

import { Box, Button, Stack, Typography } from "@mui/material";
import { useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";
import { Link } from "@/i18n/routing";
import { DESIGNER_REGISTER_PATH } from "@/lib/redirects";

export default function DesignerInvitation() {
  const t = useTranslations("common.website.home.invitation");
  return (
    <Section sx={{ py: { xs: 3, md: 5 } }}>
      <Stack sx={{ p: { xs: 3, md: 5 }, flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "flex-start", md: "center" },
        justifyContent: "space-between", gap: 2, bgcolor: "var(--yellow-100)", color: "var(--ink-900)", borderRadius: "var(--radius-lg)" }}>
        <Box>
          <Typography component="h2" variant="h5" fontWeight={800} mb={1}>{t("title")}</Typography>
          <Typography>{t("description")}</Typography>
        </Box>
        <Button component={Link} href={DESIGNER_REGISTER_PATH} variant="dark" sx={{ flexShrink: 0, minHeight: 44 }}>{t("cta")}</Button>
      </Stack>
    </Section>
  );
}
