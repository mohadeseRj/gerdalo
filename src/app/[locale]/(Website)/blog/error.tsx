"use client";

import { Alert, Button } from "@mui/material";
import { useTranslations } from "next-intl";
import Section from "@/components/website/ds/Section";

export default function BlogError() {
  const t = useTranslations("common.website.blog");
  return (
    <Section sx={{ py: 4 }}>
      <Alert severity="error" action={<Button onClick={() => window.location.reload()}>{t("retry")}</Button>}>
        {t("loadError")}
      </Alert>
    </Section>
  );
}
