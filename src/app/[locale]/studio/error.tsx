"use client";

import { Alert, Button, Container } from "@mui/material";
import { useTranslations } from "next-intl";

export default function StudioError({ reset }: { reset: () => void }) {
  const t = useTranslations("designer");
  return (
    <Container sx={{ py: 4 }}>
      <Alert severity="error" action={<Button onClick={reset}>{t("retry")}</Button>}>{t("error")}</Alert>
    </Container>
  );
}
