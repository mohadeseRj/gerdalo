import type { ReactNode } from "react";
import { Box, Button, Container, Stack, Typography } from "@mui/material";
import { getTranslations } from "next-intl/server";
import DesignerLogout from "@/components/designer/DesignerLogout";
import { requireDesigner } from "@/lib/studio-session";

export const metadata = { robots: { index: false, follow: false } };

export default async function StudioLayout({ children }: { children: ReactNode }) {
  await requireDesigner();
  const t = await getTranslations("designer");
  const taxonomy = await getTranslations("taxonomyPanel");
  return (
    <Container maxWidth="md" sx={{ py: 4 }}>
      <Stack component="header" spacing={2} mb={3}>
        <Typography variant="h5">{t("panel")}</Typography>
        <Stack component="nav" direction="row" flexWrap="wrap" aria-label={t("panel")}>
          <Button href="/studio/">{t("dashboard")}</Button>
          <Button href="/studio/products/">{t("designerProducts")}</Button>
          <Button href="/studio/taxonomies/">{taxonomy("heading")}</Button>
          <Button href="/studio/settings/">{t("settings")}</Button>
          <Button href="/studio/terms/">{t("terms")}</Button>
          <DesignerLogout />
        </Stack>
      </Stack>
      <Box component="main">{children}</Box>
    </Container>
  );
}
